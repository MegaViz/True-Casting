import crypto from "node:crypto";
import { CacheService } from "../src/core/cache/cache.service";
import { JobRegistry } from "../src/core/queue/job-registry";
import { QueueService } from "../src/core/queue/queue.service";
import { RedisService } from "../src/core/redis/redis.service";
import { SessionService } from "../src/core/session/session.service";
import { signFakeWebhook } from "../src/integrations/payments-fake";
import { BillingProcessor } from "../src/modules/billing/billing.processor";
import { BillingService } from "../src/modules/billing/billing.service";
import { PRICING_CACHE_KEY } from "../src/modules/catalog/pricing.service";
import {
  api,
  closeContext,
  createTestContext,
  idem,
  prisma,
  refreshMobile,
  type Session,
  signInPhone,
  staffSession,
  type TestContext,
} from "./harness";

let ctx: TestContext;
let city: number;

beforeAll(async () => {
  ctx = await createTestContext();
  // These suites count single credits; outreach prices have their own tests.
  await prisma.pricingSetting.updateMany({
    where: { key: { in: ["outreach_cost_low", "outreach_cost_high"] } },
    data: { value: 1 },
  });
  city = (await prisma.city.findFirstOrThrow({ where: { stateCode: "36" } }))
    .id;
});
afterAll(closeContext);

async function companyWithCredits(
  credits: number,
): Promise<Session & { companyId: string }> {
  const session = await signInPhone(ctx.app, "COMPANY");
  const company = await prisma.companyProfile.update({
    where: { memberId: session.memberId },
    data: {
      companyName: "Lens Studio",
      billingStateCode: "36",
      verificationStatus: "VERIFIED",
    },
  });
  await ctx.app.get(SessionService).refreshMember(session.memberId);
  if (credits > 0)
    await prisma.wallet.update({
      where: { companyId: company.id },
      data: { balance: credits },
    });
  return { ...session, companyId: company.id };
}

async function visibleTalent(): Promise<Session & { talentId: string }> {
  const session = await signInPhone(ctx.app, "TALENT");
  const row = await prisma.talentProfile.update({
    where: { memberId: session.memberId },
    data: {
      displayName: "Kiran",
      visibility: "VISIBLE",
      kycStatus: "APPROVED",
      categoryCodes: ["ACTOR"],
      cityId: city,
    },
  });
  return { ...session, talentId: row.id };
}

async function liveListing(companyId: string): Promise<string> {
  const listing = await prisma.listing.create({
    data: {
      companyId,
      type: "COLLAB",
      status: "LIVE",
      slug: `l-${crypto.randomBytes(6).toString("hex")}`,
      title: "Festive campaign",
      description: "A festive campaign for our brand.",
      categoryCodes: ["ACTOR"],
      languageCodes: ["te"],
      cityIds: [city],
      platforms: ["INSTAGRAM"],
      compensationType: "PAID",
      publishedAt: new Date(),
    },
  });
  return listing.id;
}

describe("chat unlock", () => {
  it("debits once, returns the same thread for free and refuses without credits", async () => {
    const company = await companyWithCredits(2);
    const talent = await visibleTalent();
    const listingId = await liveListing(company.companyId);
    const first = await api(ctx.app, "POST", "/api/v1/chat/unlock", {
      token: company.token,
      headers: idem(),
      body: { listingId, talentId: talent.talentId },
    });
    expect(first.status).toBe(200);
    expect(first.body.data.charged).toBe(true);
    const again = await api(ctx.app, "POST", "/api/v1/chat/unlock", {
      token: company.token,
      headers: idem(),
      body: { listingId, talentId: talent.talentId },
    });
    expect(again.body.data).toMatchObject({
      charged: false,
      thread: { id: first.body.data.thread.id },
    });
    expect(
      (
        await prisma.wallet.findUniqueOrThrow({
          where: { companyId: company.companyId },
        })
      ).balance,
    ).toBe(1);

    const broke = await companyWithCredits(0);
    const listing2 = await liveListing(broke.companyId);
    const refused = await api(ctx.app, "POST", "/api/v1/chat/unlock", {
      token: broke.token,
      headers: idem(),
      body: { listingId: listing2, talentId: talent.talentId },
    });
    expect(refused.status).toBe(402);
    expect(refused.body.error?.code).toBe("INSUFFICIENT_CREDITS");
    expect(
      await prisma.chatThread.count({ where: { companyId: broke.companyId } }),
    ).toBe(0);

    await ctx.drain();
    expect(
      await prisma.notification.count({
        where: { memberId: talent.memberId, type: "chat.unlocked" },
      }),
    ).toBe(1);
  });

  it("50 parallel unlocks with 10 credits open exactly 10 threads and never go negative", async () => {
    const company = await companyWithCredits(10);
    const listingId = await liveListing(company.companyId);
    // Keep OTP fixture setup within the test pool. The unlocks below still race all 50 requests.
    const talents = [];
    for (let batch = 0; batch < 5; batch++) {
      talents.push(
        ...(await Promise.all(
          Array.from({ length: 10 }, () => visibleTalent()),
        )),
      );
    }
    const results = await Promise.all(
      talents.map((t) =>
        api(ctx.app, "POST", "/api/v1/chat/unlock", {
          token: company.token,
          headers: idem(),
          body: { listingId, talentId: t.talentId },
        }),
      ),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(10);
    expect(
      results.filter((r) => r.body.error?.code === "INSUFFICIENT_CREDITS"),
    ).toHaveLength(40);
    const wallet = await prisma.wallet.findUniqueOrThrow({
      where: { companyId: company.companyId },
    });
    expect(wallet.balance).toBe(0);
    expect(
      await prisma.chatThread.count({
        where: { companyId: company.companyId },
      }),
    ).toBe(10);
    const ledger = await prisma.creditLedger.findMany({
      where: { companyId: company.companyId },
    });
    expect(ledger.reduce((sum, row) => sum + row.delta, 0)).toBe(-10);
    expect(ledger.every((row) => row.balanceAfter >= 0)).toBe(true);
  });
});

describe("messaging", () => {
  async function thread() {
    const company = await companyWithCredits(1);
    const talent = await visibleTalent();
    const listingId = await liveListing(company.companyId);
    const unlocked = await api(ctx.app, "POST", "/api/v1/chat/unlock", {
      token: company.token,
      headers: idem(),
      body: { listingId, talentId: talent.talentId },
    });
    return {
      company,
      talent,
      listingId,
      threadId: unlocked.body.data.thread.id as string,
    };
  }

  it("lets the company speak first, masks contacts and is idempotent per clientMsgId", async () => {
    const { company, talent, threadId } = await thread();
    const early = await api(
      ctx.app,
      "POST",
      `/api/v1/chat/threads/${threadId}/messages`,
      {
        token: talent.token,
        headers: idem(),
        body: { clientMsgId: crypto.randomUUID(), text: "Hi" },
      },
    );
    expect(early.body.error?.code).toBe("CHAT_NOT_STARTED");

    const clientMsgId = crypto.randomUUID();
    const sent = await api(
      ctx.app,
      "POST",
      `/api/v1/chat/threads/${threadId}/messages`,
      {
        token: company.token,
        headers: idem(),
        body: {
          clientMsgId,
          text: "Hello! Reach me at 98480 22222 or lens@studio.in",
        },
      },
    );
    expect(sent.status).toBe(201);
    expect(sent.body.data.text).toBe(
      "Hello! Reach me at [number hidden] or [email hidden]",
    );
    const stored = await prisma.chatMessage.findFirstOrThrow({
      where: { clientMsgId },
    });
    expect(stored.bodyOriginalEnc).toBeTruthy();
    expect(stored.bodyOriginalEnc).not.toContain("98480");

    const retry = await api(
      ctx.app,
      "POST",
      `/api/v1/chat/threads/${threadId}/messages`,
      {
        token: company.token,
        headers: idem(),
        body: {
          clientMsgId,
          text: "Hello! Reach me at 98480 22222 or lens@studio.in",
        },
      },
    );
    expect(retry.body.data.id).toBe(sent.body.data.id);
    expect(
      await prisma.chatMessage.count({ where: { threadId, kind: "TEXT" } }),
    ).toBe(1);

    const reply = await api(
      ctx.app,
      "POST",
      `/api/v1/chat/threads/${threadId}/messages`,
      {
        token: talent.token,
        headers: idem(),
        body: { clientMsgId: crypto.randomUUID(), text: "Hi!" },
      },
    );
    expect(reply.status).toBe(201);
    expect(
      (await prisma.chatThread.findUniqueOrThrow({ where: { id: threadId } }))
        .refundStatus,
    ).toBe("NOT_DUE");

    const history = await api(
      ctx.app,
      "GET",
      `/api/v1/chat/threads/${threadId}/messages`,
      { token: talent.token },
    );
    expect(
      history.body.data.items.map((m: { text: string }) => m.text),
    ).toEqual(["Hello! Reach me at [number hidden] or [email hidden]", "Hi!"]);
    const resync = await api(
      ctx.app,
      "GET",
      `/api/v1/chat/threads/${threadId}/messages`,
      { token: talent.token, query: { after: history.body.data.items[0].id } },
    );
    expect(resync.body.data.items).toHaveLength(1);

    const outsider = await visibleTalent();
    expect(
      (
        await api(ctx.app, "GET", `/api/v1/chat/threads/${threadId}`, {
          token: outsider.token,
        })
      ).status,
    ).toBe(404);
  });

  it("markRead never moves backwards and stays consistent under concurrent sends", async () => {
    const { company, talent, threadId } = await thread();
    const first = await api(
      ctx.app,
      "POST",
      `/api/v1/chat/threads/${threadId}/messages`,
      {
        token: company.token,
        headers: idem(),
        body: { clientMsgId: crypto.randomUUID(), text: "Message 1" },
      },
    );
    expect(first.status).toBe(201);
    const firstId = Number(first.body.data.id);

    const [readRes, secondRes] = await Promise.all([
      api(ctx.app, "POST", `/api/v1/chat/threads/${threadId}/read`, {
        token: talent.token,
        body: { lastReadMessageId: firstId },
      }),
      api(ctx.app, "POST", `/api/v1/chat/threads/${threadId}/messages`, {
        token: company.token,
        headers: idem(),
        body: { clientMsgId: crypto.randomUUID(), text: "Message 2" },
      }),
    ]);
    expect(readRes.status).toBe(200);
    expect(secondRes.status).toBe(201);
    const secondId = Number(secondRes.body.data.id);

    // Out-of-order lower read pointer must not move backwards.
    if (firstId > 1) {
      const staleRead = await api(
        ctx.app,
        "POST",
        `/api/v1/chat/threads/${threadId}/read`,
        {
          token: talent.token,
          body: { lastReadMessageId: firstId - 1 },
        },
      );
      expect(staleRead.status).toBe(200);
    }

    const state = await prisma.chatReadState.findUniqueOrThrow({
      where: { threadId_memberId: { threadId, memberId: talent.memberId } },
    });
    expect(Number(state.lastReadMessageId)).toBe(firstId);
    expect(Number(state.lastDeliveredMessageId)).toBeGreaterThanOrEqual(
      firstId,
    );
    expect(state.unreadCount).toBe(1);

    // Reading up to secondId clears unreadCount to 0.
    const finalRead = await api(
      ctx.app,
      "POST",
      `/api/v1/chat/threads/${threadId}/read`,
      {
        token: talent.token,
        body: { lastReadMessageId: secondId },
      },
    );
    expect(finalRead.status).toBe(200);
    expect(finalRead.body.data.unread).toBe(0);
  });

  it("flags repeated contact sharing and offensive language", async () => {
    await prisma.offensiveTerm.create({
      data: { term: "idiot", language: "en", match: "WORD", severity: "LOW" },
    });
    const { company, threadId } = await thread();
    for (const text of [
      "call 9848022222",
      "mail x@y.com",
      "insta: lens_studio",
      "you idiot",
    ]) {
      await api(ctx.app, "POST", `/api/v1/chat/threads/${threadId}/messages`, {
        token: company.token,
        headers: idem(),
        body: { clientMsgId: crypto.randomUUID(), text },
      });
    }
    await ctx.drain();
    expect(
      await prisma.report.count({
        where: {
          targetType: "THREAD",
          targetId: threadId,
          reason: "CONTACT_SHARING",
          source: "AUTO_FLAG",
        },
      }),
    ).toBe(1);
    expect(
      await prisma.chatMessage.count({
        where: { threadId, moderation: "FLAGGED" },
      }),
    ).toBe(1);
    expect(
      await prisma.report.count({
        where: { reason: "ABUSIVE_LANGUAGE", source: "AUTO_FLAG" },
      }),
    ).toBe(1);
  });

  it("reveals contacts after selection and closes threads on block", async () => {
    const { company, talent, listingId, threadId } = await thread();
    await prisma.talentProfile.update({
      where: { id: talent.talentId },
      data: { kycStatus: "APPROVED" },
    });
    await prisma.member.update({
      where: { id: talent.memberId },
      data: { onboardingStep: "DONE" },
    });
    await ctx.app.get(SessionService).refreshMember(talent.memberId);
    const applicant = await refreshMobile(ctx.app, talent);
    const applied = await api(ctx.app, "POST", "/api/v1/applications", {
      token: applicant.token,
      headers: idem(),
      body: { listingId, disclosures: { ad: 1 } },
    });
    expect(applied.status).toBe(201);
    expect(
      (
        await api(
          ctx.app,
          "POST",
          `/api/v1/applications/${applied.body.data.id}/select`,
          { token: company.token },
        )
      ).status,
    ).toBe(200);
    await ctx.drain();
    expect(
      (await prisma.chatThread.findUniqueOrThrow({ where: { id: threadId } }))
        .contactsRevealedAt,
    ).not.toBeNull();
    const open = await api(
      ctx.app,
      "POST",
      `/api/v1/chat/threads/${threadId}/messages`,
      {
        token: company.token,
        headers: idem(),
        body: {
          clientMsgId: crypto.randomUUID(),
          text: "My number is 9848022222",
        },
      },
    );
    expect(open.body.data.text).toBe("My number is 9848022222");

    const link = await api(
      ctx.app,
      "POST",
      `/api/v1/chat/threads/${threadId}/post-link`,
      { token: applicant.token, body: { url: "https://evil.example/p" } },
    );
    expect(link.body.error?.code).toBe("POST_LINK_NOT_ALLOWED");
    expect(
      (
        await api(
          ctx.app,
          "POST",
          `/api/v1/chat/threads/${threadId}/post-link`,
          {
            token: applicant.token,
            body: { url: "https://www.instagram.com/p/abc/" },
          },
        )
      ).status,
    ).toBe(201);

    const terms = await api(
      ctx.app,
      "POST",
      `/api/v1/chat/threads/${threadId}/agreed-terms`,
      {
        token: company.token,
        body: { amountPaise: 1_000_000, deliverables: "2 reels" },
      },
    );
    expect(terms.body.data.version).toBe(1);
    const v2 = await api(
      ctx.app,
      "POST",
      `/api/v1/chat/threads/${threadId}/agreed-terms`,
      {
        token: company.token,
        body: { amountPaise: 1_200_000, deliverables: "2 reels + 1 story" },
      },
    );
    expect(
      (
        await api(
          ctx.app,
          "POST",
          `/api/v1/agreed-terms/${terms.body.data.id}/confirm`,
          { token: applicant.token },
        )
      ).body.error?.code,
    ).toBe("INVALID_TRANSITION");
    expect(
      (
        await api(
          ctx.app,
          "POST",
          `/api/v1/agreed-terms/${v2.body.data.id}/confirm`,
          { token: applicant.token },
        )
      ).body.data.status,
    ).toBe("CONFIRMED");

    await api(ctx.app, "POST", "/api/v1/blocks", {
      token: applicant.token,
      body: { memberId: company.memberId },
    });
    const blocked = await api(
      ctx.app,
      "POST",
      `/api/v1/chat/threads/${threadId}/messages`,
      {
        token: company.token,
        headers: idem(),
        body: { clientMsgId: crypto.randomUUID(), text: "Hello?" },
      },
    );
    expect(blocked.body.error?.code).toBe("THREAD_CLOSED");
  });
});

describe("72-hour refund", () => {
  it("refunds a credit exactly once when the talent never replies", async () => {
    const company = await companyWithCredits(1);
    const talent = await visibleTalent();
    const listingId = await liveListing(company.companyId);
    const unlocked = await api(ctx.app, "POST", "/api/v1/chat/unlock", {
      token: company.token,
      headers: idem(),
      body: { listingId, talentId: talent.talentId },
    });
    const threadId = unlocked.body.data.thread.id;
    await ctx.drain();
    expect(
      (
        await prisma.wallet.findUniqueOrThrow({
          where: { companyId: company.companyId },
        })
      ).balance,
    ).toBe(0);
    await prisma.chatThread.update({
      where: { id: threadId },
      data: { refundDueAt: new Date(Date.now() - 1000) },
    });
    await ctx.drain();
    // The delayed per-thread check and three concurrent sweeps race; only one refund may land.
    const registry = ctx.app.get(JobRegistry);
    await Promise.all([
      ctx.app.get(QueueService).drain({ includeDelayed: true }),
      ...[1, 2, 3].map(() => registry.run("refund.sweep", {})),
    ]);
    await ctx.drain();
    expect(
      (
        await prisma.wallet.findUniqueOrThrow({
          where: { companyId: company.companyId },
        })
      ).balance,
    ).toBe(1);
    expect(
      await prisma.creditLedger.count({
        where: { companyId: company.companyId, reason: "NO_REPLY_REFUND" },
      }),
    ).toBe(1);
    expect(
      await prisma.notification.count({
        where: { memberId: company.memberId, type: "credits.refunded" },
      }),
    ).toBe(1);
  });
});

describe("refund amount", () => {
  it("returns what was charged even when the unlock price changed later", async () => {
    const company = await companyWithCredits(1);
    const talent = await visibleTalent();
    const listingId = await liveListing(company.companyId);
    const unlocked = await api(ctx.app, "POST", "/api/v1/chat/unlock", {
      token: company.token,
      headers: idem(),
      body: { listingId, talentId: talent.talentId },
    });
    await prisma.pricingSetting.upsert({
      where: { key: "unlock_cost" },
      create: { key: "unlock_cost", value: 5 },
      update: { value: 5 },
    });
    await ctx.app.get(CacheService).del(PRICING_CACHE_KEY);
    try {
      await prisma.chatThread.update({
        where: { id: unlocked.body.data.thread.id },
        data: { refundDueAt: new Date(Date.now() - 1000) },
      });
      await ctx.app.get(JobRegistry).run("refund.sweep", {});
      expect(
        (
          await prisma.wallet.findUniqueOrThrow({
            where: { companyId: company.companyId },
          })
        ).balance,
      ).toBe(1);
    } finally {
      await prisma.pricingSetting.delete({ where: { key: "unlock_cost" } });
      await ctx.app.get(CacheService).del(PRICING_CACHE_KEY);
    }
  });
});

describe("billing", () => {
  async function packs() {
    return prisma.creditPack.create({
      data: {
        code: `PACK${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
        labels: { en: "10 credits" },
        credits: 10,
        pricePaise: 100_000n,
      },
    });
  }

  it("offers an immediately purchasable sandbox pack when no packs are on sale", async () => {
    const company = await companyWithCredits(0);
    const cache = ctx.app.get(CacheService);
    await cache.delByTag("pricing");
    const active = await prisma.creditPack.findMany({
      where: { active: true },
      select: { id: true },
    });
    await prisma.creditPack.updateMany({ data: { active: false } });
    try {
      const catalog = await api(ctx.app, "GET", "/api/v1/billing/catalog", {
        token: company.token,
      });
      const [pack] = catalog.body.data.creditPacks;
      expect(pack).toMatchObject({ code: "QA_SANDBOX_10", credits: 10 });
      const order = await api(ctx.app, "POST", "/api/v1/billing/orders", {
        token: company.token,
        headers: idem(),
        body: { kind: "CREDIT_PACK", itemId: pack.id },
      });
      expect(order.status).toBe(201);
    } finally {
      await prisma.creditPack.updateMany({
        where: { code: "QA_SANDBOX_10" },
        data: { active: false },
      });
      await prisma.creditPack.updateMany({
        where: { id: { in: active.map((pack) => pack.id) } },
        data: { active: true },
      });
      await cache.delByTag("pricing");
    }
  });

  it("buys a pack through the fake checkout: credits, GST invoice, PDF by email", async () => {
    const pack = await packs();
    const company = await companyWithCredits(0);
    await prisma.companyProfile.update({
      where: { id: company.companyId },
      data: { workEmail: "accounts@lens.in", workEmailVerifiedAt: new Date() },
    });
    const catalog = await api(ctx.app, "GET", "/api/v1/billing/catalog", {
      token: company.token,
    });
    expect(
      catalog.body.data.creditPacks.find(
        (p: { id: string }) => p.id === pack.id,
      ),
    ).toMatchObject({ pricePaise: 100_000, totalPaise: 118_000 });

    const order = await api(ctx.app, "POST", "/api/v1/billing/orders", {
      token: company.token,
      headers: idem(),
      body: { kind: "CREDIT_PACK", itemId: pack.id },
    });
    expect(order.status).toBe(201);
    expect(order.body.data.order).toMatchObject({
      cgstPaise: 9_000,
      sgstPaise: 9_000,
      igstPaise: 0,
      totalPaise: 118_000,
      status: "CREATED",
    });
    expect(order.body.data.checkout.checkoutUrl).toContain(
      `/api/v1/dev/fake-checkout/${order.body.data.order.id}`,
    );

    const page = await api(
      ctx.app,
      "GET",
      `/api/v1/dev/fake-checkout/${order.body.data.order.id}`,
    );
    expect(page.raw).toContain("Fake checkout");
    ctx.emails.length = 0;
    const pay = await api(
      ctx.app,
      "POST",
      `/api/v1/dev/fake-checkout/${order.body.data.order.id}/pay`,
    );
    expect(pay.body.data).toMatchObject({ outcome: "pay", duplicate: false });
    const again = await api(
      ctx.app,
      "POST",
      `/api/v1/dev/fake-checkout/${order.body.data.order.id}/pay`,
    );
    expect(again.body.data.duplicate).toBe(true);
    await ctx.drain();

    expect(
      (
        await prisma.wallet.findUniqueOrThrow({
          where: { companyId: company.companyId },
        })
      ).balance,
    ).toBe(10);
    const invoice = await prisma.invoice.findUniqueOrThrow({
      where: { orderId: order.body.data.order.id },
    });
    expect(invoice.invoiceNumber).toMatch(/^TC\/\d{4}-\d{2}\/000001$/);
    expect(invoice.pdfMediaId).not.toBeNull();
    const mail = ctx.emails.find((e) => e.to === "accounts@lens.in");
    expect(mail?.attachments?.[0]?.content.subarray(0, 5).toString()).toBe(
      "%PDF-",
    );
    const pdf = await api(
      ctx.app,
      "GET",
      `/api/v1/billing/invoices/${invoice.id}/pdf`,
      { token: company.token },
    );
    expect(pdf.body.data.url).toBeTruthy();
    const other = await companyWithCredits(0);
    expect(
      (
        await api(
          ctx.app,
          "GET",
          `/api/v1/billing/invoices/${invoice.id}/pdf`,
          { token: other.token },
        )
      ).status,
    ).toBe(404);
  });

  it("returns HTML confirmation when browser form submits fake checkout (B_047)", async () => {
    const pack = await packs();
    const company = await companyWithCredits(0);
    const order = await api(ctx.app, "POST", "/api/v1/billing/orders", {
      token: company.token,
      headers: idem(),
      body: { kind: "CREDIT_PACK", itemId: pack.id },
    });
    expect(order.status).toBe(201);
    const htmlConfirm = await api(
      ctx.app,
      "POST",
      `/api/v1/dev/fake-checkout/${order.body.data.order.id}/pay`,
      { headers: { accept: "text/html,application/xhtml+xml" } },
    );
    expect(htmlConfirm.status).toBe(200);
    expect(htmlConfirm.headers["content-type"]).toContain("text/html");
    expect(htmlConfirm.raw).toContain("Payment recorded");
  });

  it("charges IGST across states and refuses forged webhooks", async () => {
    const pack = await packs();
    const company = await companyWithCredits(0);
    const order = await api(ctx.app, "POST", "/api/v1/billing/orders", {
      token: company.token,
      headers: idem(),
      body: {
        kind: "CREDIT_PACK",
        itemId: pack.id,
        billing: { name: "Lens Studio Pvt Ltd", stateCode: "29" },
      },
    });
    expect(order.body.data.order).toMatchObject({
      igstPaise: 18_000,
      cgstPaise: 0,
      totalPaise: 118_000,
    });
    const raw = JSON.stringify({
      eventId: "forged",
      type: "payment.captured",
      providerOrderId: "x",
      providerPaymentId: "y",
      amountPaise: "1",
    });
    const forged = await api(ctx.app, "POST", "/api/v1/webhooks/payments", {
      body: JSON.parse(raw),
      headers: { "x-fake-signature": "0".repeat(64) },
    });
    expect(forged.body.error?.code).toBe("WEBHOOK_SIGNATURE_INVALID");
  });

  it("a failure webhook after payment does not undo the order", async () => {
    const pack = await packs();
    const company = await companyWithCredits(0);
    const order = await api(ctx.app, "POST", "/api/v1/billing/orders", {
      token: company.token,
      headers: idem(),
      body: { kind: "CREDIT_PACK", itemId: pack.id },
    });
    const row = await prisma.order.findUniqueOrThrow({
      where: { id: order.body.data.order.id },
    });
    const send = (type: string, eventId: string) => {
      const raw = JSON.stringify({
        eventId,
        type,
        providerOrderId: row.providerOrderId,
        providerPaymentId: `pay-${eventId}`,
        amountPaise: row.totalPaise.toString(),
      });
      return ctx.app.get(BillingService).handleWebhook(Buffer.from(raw), {
        "x-fake-signature": signFakeWebhook(
          process.env.PAYMENTS_WEBHOOK_SECRET as string,
          raw,
        ),
      });
    };
    await send("payment.captured", "e1");
    await send("payment.failed", "e2");
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: row.id } })).status,
    ).toBe("PAID");
  });

  async function paidOrder() {
    const pack = await packs();
    const company = await companyWithCredits(0);
    const order = await api(ctx.app, "POST", "/api/v1/billing/orders", {
      token: company.token,
      headers: idem(),
      body: { kind: "CREDIT_PACK", itemId: pack.id },
    });
    const row = await prisma.order.findUniqueOrThrow({
      where: { id: order.body.data.order.id },
    });
    const send = (type: string, eventId: string) => {
      const raw = JSON.stringify({
        eventId,
        type,
        providerOrderId: row.providerOrderId,
        providerPaymentId: `pay-${eventId}`,
        amountPaise: row.totalPaise.toString(),
      });
      return ctx.app.get(BillingService).handleWebhook(Buffer.from(raw), {
        "x-fake-signature": signFakeWebhook(
          process.env.PAYMENTS_WEBHOOK_SECRET as string,
          raw,
        ),
      });
    };
    return { row, send, company, pack };
  }

  it("processes a webhook whose earlier run died before finishing", async () => {
    const { row, send } = await paidOrder();
    const eventId = `stuck-${crypto.randomUUID()}`;
    await prisma.paymentWebhookEvent.create({
      data: {
        provider: row.provider,
        eventId,
        type: "payment.captured",
        payload: {},
      },
    });
    expect(await send("payment.captured", eventId)).toEqual({
      duplicate: false,
    });
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: row.id } })).status,
    ).toBe("PAID");
    expect(await send("payment.captured", eventId)).toEqual({
      duplicate: true,
    });
  });

  it("grants one credit pack when a signed capture arrives twice in parallel", async () => {
    const { row, company, pack } = await paidOrder();
    const body = {
      eventId: `parallel-${crypto.randomUUID()}`,
      type: "payment.captured",
      providerOrderId: row.providerOrderId,
      providerPaymentId: `pay-${crypto.randomUUID()}`,
      amountPaise: row.totalPaise.toString(),
    };
    const headers = {
      "x-fake-signature": signFakeWebhook(
        process.env.PAYMENTS_WEBHOOK_SECRET as string,
        JSON.stringify(body),
      ),
    };
    const capture = () =>
      api(ctx.app, "POST", "/api/v1/webhooks/payments", { body, headers });
    const responses = await Promise.all([capture(), capture()]);
    expect(responses.map((res) => res.status)).toEqual([200, 200]);
    const ledger = await prisma.creditLedger.findMany({
      where: { companyId: company.companyId },
    });
    expect(ledger).toEqual([expect.objectContaining({ delta: pack.credits })]);
    expect(
      await prisma.wallet.findUnique({
        where: { companyId: company.companyId },
      }),
    ).toMatchObject({ balance: pack.credits });
  });

  it("accepts the provider's refund echo after the order was already refunded", async () => {
    const { row, send } = await paidOrder();
    await send("payment.captured", `c-${crypto.randomUUID()}`);
    await ctx.app.get(BillingService).recordRefund(row.id, null);
    await expect(
      send("refund.processed", `r-${crypto.randomUUID()}`),
    ).resolves.toEqual({ duplicate: false });
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: row.id } })).status,
    ).toBe("REFUNDED");
  });

  it("lets a client retry an order whose gateway call failed", async () => {
    const pack = await packs();
    const company = await companyWithCredits(0);
    const headers = idem();
    const body = { kind: "CREDIT_PACK", itemId: pack.id };
    const first = await api(ctx.app, "POST", "/api/v1/billing/orders", {
      token: company.token,
      headers,
      body,
    });
    // Simulate the gateway failing after the order row was saved.
    await prisma.order.update({
      where: { id: first.body.data.order.id },
      data: { providerOrderId: null },
    });
    await prisma.idempotencyKey.deleteMany({
      where: { memberId: company.memberId },
    });
    const redis = ctx.app.get(RedisService);
    const keys = await redis.queue.keys(redis.key("idem", "*"));
    if (keys.length > 0) await redis.queue.del(...keys);
    const retry = await api(ctx.app, "POST", "/api/v1/billing/orders", {
      token: company.token,
      headers,
      body,
    });
    expect(retry.status).toBe(201);
    expect(retry.body.data.order.id).toBe(first.body.data.order.id);
    expect(
      await prisma.order.count({ where: { companyId: company.companyId } }),
    ).toBe(1);
  });

  it("numbers 20 concurrent invoices without gaps or duplicates", async () => {
    const pack = await packs();
    const company = await companyWithCredits(0);
    const orders = await Promise.all(
      Array.from({ length: 20 }, () =>
        api(ctx.app, "POST", "/api/v1/billing/orders", {
          token: company.token,
          headers: idem(),
          body: { kind: "CREDIT_PACK", itemId: pack.id },
        }),
      ),
    );
    const billing = ctx.app.get(BillingService);
    await Promise.all(
      orders.map((o, i) =>
        billing.fulfil(o.body.data.order.id, {
          providerPaymentId: `p-${i}-${crypto.randomUUID()}`,
          amountPaise: 118_000n,
          raw: {},
        }),
      ),
    );
    const numbers = (
      await prisma.invoice.findMany({ where: { companyId: company.companyId } })
    ).map((inv) => Number(inv.invoiceNumber.split("/")[2]));
    const sequence = numbers.sort((a, b) => a - b);
    expect(new Set(sequence).size).toBe(20);
    expect(sequence[19]! - sequence[0]!).toBe(19);
    expect(
      (
        await prisma.wallet.findUniqueOrThrow({
          where: { companyId: company.companyId },
        })
      ).balance,
    ).toBe(200);
    await ctx.app.get(BillingProcessor).generate(
      (
        await prisma.invoice.findFirstOrThrow({
          where: { companyId: company.companyId },
        })
      ).id,
    );
  });

  it("admin credit adjustments and refunds are audited and keep the ledger consistent", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const support = await staffSession(ctx.app, "Support");
    const company = await companyWithCredits(0);
    const denied = await api(ctx.app, "POST", "/api/v1/admin/credits/adjust", {
      token: support.token,
      body: { companyId: company.companyId, delta: 5, reason: "Goodwill" },
    });
    expect(denied.status).toBe(403);
    expect(
      (
        await api(ctx.app, "POST", "/api/v1/admin/credits/adjust", {
          token: admin.token,
          body: { companyId: company.companyId, delta: 5, reason: "Goodwill" },
        })
      ).body.data.balance,
    ).toBe(5);
    expect(
      (
        await api(ctx.app, "POST", "/api/v1/admin/credits/adjust", {
          token: admin.token,
          body: { companyId: company.companyId, delta: -9, reason: "Oops" },
        })
      ).body.error?.code,
    ).toBe("INSUFFICIENT_CREDITS");
    expect(
      await prisma.auditLog.count({
        where: { action: "credits.adjust", entityId: company.companyId },
      }),
    ).toBe(1);

    const pack = await packs();
    const order = await api(ctx.app, "POST", "/api/v1/billing/orders", {
      token: company.token,
      headers: idem(),
      body: { kind: "CREDIT_PACK", itemId: pack.id },
    });
    await api(
      ctx.app,
      "POST",
      `/api/v1/dev/fake-checkout/${order.body.data.order.id}/pay`,
    );
    const refund = await api(
      ctx.app,
      "POST",
      `/api/v1/admin/orders/${order.body.data.order.id}/refund`,
      { token: admin.token },
    );
    expect(refund.body.data.status).toBe("REFUNDED");
    const ledger = await prisma.creditLedger.findMany({
      where: { companyId: company.companyId },
      orderBy: { id: "asc" },
    });
    const wallet = await prisma.wallet.findUniqueOrThrow({
      where: { companyId: company.companyId },
    });
    expect(ledger.reduce((s, r) => s + r.delta, 0)).toBe(wallet.balance);
    expect(ledger.at(-1)?.balanceAfter).toBe(wallet.balance);
    expect(
      await prisma.creditNote.count({
        where: { companyId: company.companyId },
      }),
    ).toBe(1);
  });
});
