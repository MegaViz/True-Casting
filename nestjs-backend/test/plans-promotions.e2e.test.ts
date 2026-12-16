/** Unlock prices, invitations, promotions, subscriptions, entitlements, exports, admin billing. */
import crypto from "node:crypto";
import type { PaymentProvider } from "../src/core/adapters/adapters";
import { PAYMENT_PROVIDER } from "../src/core/adapters/adapters";
import { JobRegistry } from "../src/core/queue/job-registry";
import { BillingService } from "../src/modules/billing/billing.service";
import {
  applyTo,
  type Company,
  makeCompany,
  makeListing,
  makeTalent,
  unlockChat,
} from "./fixtures";
import {
  api,
  closeContext,
  createTestContext,
  idem,
  prisma,
  type Session,
  staffSession,
  type TestContext,
} from "./harness";
import { signFakeWebhook } from "../src/integrations/payments-fake";

let ctx: TestContext;
let admin: Session;
let support: Session;
let planId: string;

beforeAll(async () => {
  ctx = await createTestContext();
  [admin, support] = await Promise.all([
    staffSession(ctx.app, "Admin"),
    staffSession(ctx.app, "Support"),
  ]);
  const plan = await prisma.plan.create({
    data: {
      code: "STARTER_T",
      labels: { en: "Starter" },
      pricePaise: 299_900n,
      interval: "MONTH",
      creditsPerPeriod: 40,
      featuredListingsPerPeriod: 2,
      perks: {
        seats: 3,
        exports: true,
        verifiedClientBadge: true,
        prioritySupport: true,
      },
    },
  });
  planId = plan.id;
});
afterAll(closeContext);

const get = (s: Session, url: string, query?: Record<string, string>) =>
  api(ctx.app, "GET", `/api/v1${url}`, { token: s.token, query });
const post = (s: Session, url: string, body: unknown = {}, headers = idem()) =>
  api(ctx.app, "POST", `/api/v1${url}`, { token: s.token, body, headers });
const balance = async (c: Company) =>
  (await prisma.wallet.findUniqueOrThrow({ where: { companyId: c.companyId } }))
    .balance;

async function webhook(body: Record<string, unknown>) {
  const raw = Buffer.from(JSON.stringify(body));
  return ctx.app.get(BillingService).handleWebhook(raw, {
    "x-fake-signature": signFakeWebhook(
      process.env.PAYMENTS_WEBHOOK_SECRET as string,
      raw,
    ),
  });
}

async function subscribe(company: Company) {
  const created = await post(company, "/billing/subscriptions", { planId });
  expect(created.status).toBe(201);
  const subscription = await prisma.subscription.findUniqueOrThrow({
    where: { id: created.body.data.subscriptionId },
  });
  const total = created.body.data.order.totalPaise as number;
  const charge = (paymentId: string, amount = total) =>
    webhook({
      eventId: crypto.randomUUID(),
      type: "subscription.charged",
      providerSubscriptionId: subscription.providerSubscriptionId,
      providerPaymentId: paymentId,
      amountPaise: String(amount),
    });
  const event = (type: string) =>
    webhook({
      eventId: crypto.randomUUID(),
      type,
      providerSubscriptionId: subscription.providerSubscriptionId,
    });
  return { created, subscription, charge, event };
}

describe("unlock price", () => {
  it("charges applicants 1, direct outreach 2 or 3, and refunds exactly that", async () => {
    const company = await makeCompany(ctx.app, { credits: 20 });
    const listingId = await makeListing(company.companyId);
    const small = await makeTalent(ctx.app, { followersTotal: 100_000n });
    const big = await makeTalent(ctx.app, { followersTotal: 100_001n });
    const applicant = await makeTalent(ctx.app, { followersTotal: 900_000n });
    const left = await makeTalent(ctx.app);
    await applyTo(listingId, company.companyId, applicant.talentId);
    await applyTo(listingId, company.companyId, left.talentId, {
      status: "WITHDRAWN",
    });
    const quote = async (talentId: string) =>
      (await get(company, "/chat/unlock-quote", { listingId, talentId })).body
        .data;
    expect(await quote(small.talentId)).toEqual({
      cost: 2,
      kind: "DIRECT",
      balance: 20,
      threadId: null,
    });
    expect((await quote(big.talentId)).cost).toBe(3);
    expect(await quote(applicant.talentId)).toMatchObject({
      cost: 1,
      kind: "APPLICANT",
    });
    expect((await quote(left.talentId)).cost).toBe(2);

    const stale = await unlockChat(ctx.app, company, listingId, big.talentId, {
      expectedCost: 2,
    });
    expect(stale.status).toBe(409);
    expect(stale.body.error).toMatchObject({
      code: "UNLOCK_PRICE_CHANGED",
      details: { cost: 3 },
    });
    expect(await balance(company)).toBe(20);

    const ok = await unlockChat(ctx.app, company, listingId, big.talentId, {
      expectedCost: 3,
    });
    expect(ok.status).toBe(200);
    expect(await balance(company)).toBe(17);
    await unlockChat(ctx.app, company, listingId, applicant.talentId);
    expect(await balance(company)).toBe(16);
    expect((await quote(big.talentId)).threadId).toBe(ok.body.data.thread.id);

    await prisma.chatThread.update({
      where: { id: ok.body.data.thread.id },
      data: { refundDueAt: new Date(Date.now() - 1000) },
    });
    await ctx.app.get(JobRegistry).run("refund.sweep", {});
    expect(await balance(company)).toBe(19);
    const other = await makeCompany(ctx.app);
    expect(
      (
        await get(other, "/chat/unlock-quote", {
          listingId,
          talentId: small.talentId,
        })
      ).status,
    ).toBe(404);
  });
});

describe("invitations", () => {
  const invite = (c: Company, listingId: string, talentId: string) =>
    post(c, "/invitations", { listingId, talentId, message: "Join us" });

  it("charges one credit on acceptance and opens the conversation once", async () => {
    const company = await makeCompany(ctx.app, { credits: 5 });
    const listingId = await makeListing(company.companyId);
    const talent = await makeTalent(ctx.app, { followersTotal: 900_000n });
    const sent = await invite(company, listingId, talent.talentId);
    expect(sent.status).toBe(201);
    expect(await balance(company)).toBe(5);
    expect(
      (await invite(company, listingId, talent.talentId)).body.error?.code,
    ).toBe("ALREADY_INVITED");
    await ctx.drain();
    expect(
      await prisma.notification.count({
        where: { memberId: talent.memberId, type: "invitation.received" },
      }),
    ).toBe(1);
    const mine = await get(talent, "/invitations/mine");
    expect(mine.body.data.items[0]).toMatchObject({
      status: "PENDING",
      message: "Join us",
      listing: { id: listingId },
    });
    const id = sent.body.data.id;
    const stranger = await makeTalent(ctx.app);
    expect((await post(stranger, `/invitations/${id}/accept`)).status).toBe(
      404,
    );
    const [a, b] = await Promise.all([
      post(talent, `/invitations/${id}/accept`),
      post(talent, `/invitations/${id}/accept`),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await balance(company)).toBe(4);
    const thread = await prisma.chatThread.findFirstOrThrow({
      where: { listingId, talentId: talent.talentId },
    });
    expect(thread.refundStatus).toBe("NOT_DUE");
    await ctx.drain();
    expect(
      await prisma.notification.count({
        where: { memberId: company.memberId, type: "invitation.accepted" },
      }),
    ).toBe(1);
    expect(
      (await get(company, "/invitations/sent", { listingId })).body.data
        .items[0],
    ).toMatchObject({ status: "ACCEPTED", threadId: thread.id });
  });

  it("with one credit two accepts open one conversation; the other unlocks later for 1", async () => {
    const company = await makeCompany(ctx.app, { credits: 1 });
    const listingId = await makeListing(company.companyId);
    const talents = await Promise.all([
      makeTalent(ctx.app, { followersTotal: 500_000n }),
      makeTalent(ctx.app, { followersTotal: 500_000n }),
    ]);
    const sent = [];
    for (const t of talents)
      sent.push(await invite(company, listingId, t.talentId));
    await Promise.all(
      talents.map((t, i) =>
        post(t, `/invitations/${sent[i]?.body.data.id}/accept`),
      ),
    );
    expect(await balance(company)).toBe(0);
    const threads = await prisma.chatThread.findMany({ where: { listingId } });
    expect(threads).toHaveLength(1);
    const waiting = talents.find((t) => t.talentId !== threads[0]?.talentId)!;
    await prisma.wallet.update({
      where: { companyId: company.companyId },
      data: { balance: 3 },
    });
    await unlockChat(ctx.app, company, listingId, waiting.talentId);
    expect(await balance(company)).toBe(2);
  });

  it("refuses expired, blocked, duplicate and ineligible invitations", async () => {
    const company = await makeCompany(ctx.app, { credits: 5 });
    const listingId = await makeListing(company.companyId);
    const talent = await makeTalent(ctx.app);
    const sent = await invite(company, listingId, talent.talentId);
    const id = sent.body.data.id;
    await prisma.invitation.update({
      where: { id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(
      (await post(talent, `/invitations/${id}/accept`)).body.error?.code,
    ).toBe("INVITATION_CLOSED");
    await ctx.app.get(JobRegistry).run("invitations.expire", {});
    expect(
      (await prisma.invitation.findUniqueOrThrow({ where: { id } })).status,
    ).toBe("EXPIRED");

    const blocker = await makeTalent(ctx.app);
    const second = await invite(company, listingId, blocker.talentId);
    await post(blocker, "/blocks", { memberId: company.memberId });
    expect(
      (await post(blocker, `/invitations/${second.body.data.id}/accept`)).body
        .error?.code,
    ).toBe("INVITATION_NOT_FOUND");

    const applied = await makeTalent(ctx.app);
    await applyTo(listingId, company.companyId, applied.talentId);
    expect(
      (await invite(company, listingId, applied.talentId)).body.error?.code,
    ).toBe("ALREADY_APPLIED");
    const minor = await makeTalent(ctx.app, { isMinor: true });
    expect(
      (await invite(company, listingId, minor.talentId)).body.error?.code,
    ).toBe("ROLE_NOT_ELIGIBLE");
    const draft = await makeListing(company.companyId, { status: "DRAFT" });
    expect(
      (await invite(company, draft, applied.talentId)).body.error?.code,
    ).toBe("LISTING_NOT_LIVE");
    const other = await makeCompany(ctx.app);
    expect((await invite(other, listingId, applied.talentId)).status).toBe(404);
    const unverified = await makeCompany(ctx.app, { verified: false });
    expect(
      (await invite(unverified, listingId, applied.talentId)).body.error?.code,
    ).toBe("COMPANY_NOT_VERIFIED");
    const third = await makeTalent(ctx.app);
    const cancelled = await invite(company, listingId, third.talentId);
    const path = `/invitations/${cancelled.body.data.id}`;
    expect((await post(other, `${path}/cancel`)).status).toBe(404);
    expect((await post(company, `${path}/cancel`)).status).toBe(200);
    expect((await post(third, `${path}/decline`)).body.error?.code).toBe(
      "INVITATION_CLOSED",
    );
  });
});

describe("subscriptions", () => {
  it("grants once per charge, through duplicates, renewals and mismatches", async () => {
    const company = await makeCompany(ctx.app);
    const { created, subscription, charge } = await subscribe(company);
    expect(created.body.data.checkout.checkoutUrl).toContain(
      `/fake-checkout/subscriptions/${subscription.id}`,
    );
    expect(await balance(company)).toBe(0);
    await expect(charge("sub-wrong", 1)).rejects.toThrow();
    expect(await balance(company)).toBe(0);

    const first = `pay-${crypto.randomUUID()}`;
    await charge(first);
    await charge(first);
    expect(await balance(company)).toBe(40);
    const current = (await get(company, "/billing/subscriptions/current")).body
      .data;
    expect(current).toMatchObject({
      subscription: {
        status: "ACTIVE",
        featuredRemaining: 2,
        plan: { code: "STARTER_T" },
      },
      entitlements: { seats: 3, exports: true },
    });
    const renewal = `pay-${crypto.randomUUID()}`;
    await Promise.allSettled([charge(renewal), charge(renewal)]);
    expect(await balance(company)).toBe(80);
    expect(
      await prisma.invoice.count({ where: { companyId: company.companyId } }),
    ).toBe(2);
    const row = await prisma.subscription.findUniqueOrThrow({
      where: { id: subscription.id },
    });
    expect(row.currentPeriodEnd!.getTime()).toBeGreaterThan(
      Date.now() + 50 * 86_400_000,
    );
    expect(
      (await post(company, "/billing/subscriptions", { planId })).body.error
        ?.code,
    ).toBe("SUBSCRIPTION_ACTIVE");
  });

  it("an abandoned checkout does not block a new one", async () => {
    const company = await makeCompany(ctx.app);
    const first = await subscribe(company);
    const second = await subscribe(company);
    expect(second.subscription.id).not.toBe(first.subscription.id);
    await second.charge(`pay-${crypto.randomUUID()}`);
    expect(await balance(company)).toBe(40);
  });

  it("keeps perks while past due, ends them when halted, and cancels at period end", async () => {
    const company = await makeCompany(ctx.app);
    const { charge, event } = await subscribe(company);
    await charge(`pay-${crypto.randomUUID()}`);
    const state = async () =>
      (await get(company, "/billing/subscriptions/current")).body.data;
    await event("subscription.pending");
    expect((await state()).entitlements.exports).toBe(true);
    expect((await state()).subscription.status).toBe("PAST_DUE");
    await event("subscription.halted");
    expect(await state()).toMatchObject({
      subscription: null,
      entitlements: { seats: 1, exports: false },
    });

    const other = await makeCompany(ctx.app);
    const sub = await subscribe(other);
    await sub.charge(`pay-${crypto.randomUUID()}`);
    const cancelled = await api(
      ctx.app,
      "DELETE",
      "/api/v1/billing/subscriptions/current",
      { token: other.token },
    );
    expect(cancelled.body.data.cancelAtPeriodEnd).toBe(true);
    const end = (days: number) =>
      prisma.subscription.update({
        where: { id: sub.subscription.id },
        data: { currentPeriodEnd: new Date(Date.now() - days * 86_400_000) },
      });
    const status = async () =>
      (
        await prisma.subscription.findUniqueOrThrow({
          where: { id: sub.subscription.id },
        })
      ).status;
    await end(0.01);
    await ctx.app.get(BillingService).lapseSubscriptions();
    expect(await status()).toBe("EXPIRED");

    await prisma.subscription.update({
      where: { id: sub.subscription.id },
      data: { status: "ACTIVE", cancelAtPeriodEnd: false },
    });
    await end(1);
    await ctx.app.get(BillingService).lapseSubscriptions();
    expect(await status()).toBe("PAST_DUE");
    await ctx.app.get(BillingService).lapseSubscriptions();
    expect(await status()).toBe("PAST_DUE");
    await end(4);
    await ctx.app.get(BillingService).lapseSubscriptions();
    expect(await status()).toBe("EXPIRED");
  });

  it("plans cannot be bought as one-off orders", async () => {
    const company = await makeCompany(ctx.app);
    expect(
      (
        await post(company, "/billing/orders", {
          kind: "PLAN_PERIOD",
          itemId: planId,
        })
      ).body.error?.code,
    ).toBe("ITEM_NOT_FOUND");
  });
});

describe("webhooks and reconciliation", () => {
  it("acknowledges unknown orders, unknown subscriptions and other events", async () => {
    for (const body of [
      {
        type: "payment.captured",
        providerOrderId: "order_not_ours",
        providerPaymentId: "p1",
        amountPaise: "100",
      },
      { type: "payment.captured", providerPaymentId: "p2", amountPaise: "1" },
      {
        type: "subscription.charged",
        providerSubscriptionId: "sub_not_ours",
        providerPaymentId: "p3",
        amountPaise: "100",
      },
      { type: "settlement.processed" },
    ])
      expect(await webhook({ eventId: crypto.randomUUID(), ...body })).toEqual({
        duplicate: false,
      });
  });

  it("fulfils a paid order whose webhook never arrived, and isolates failures", async () => {
    const company = await makeCompany(ctx.app);
    const pack = await prisma.creditPack.create({
      data: {
        code: "REC_PACK",
        labels: { en: "Ten" },
        credits: 10,
        pricePaise: 100_000n,
      },
    });
    const order = async () => {
      const r = await post(company, "/billing/orders", {
        kind: "CREDIT_PACK",
        itemId: pack.id,
      });
      await prisma.order.update({
        where: { id: r.body.data.order.id },
        data: { createdAt: new Date(Date.now() - 3_600_000) },
      });
      return prisma.order.findUniqueOrThrow({
        where: { id: r.body.data.order.id },
      });
    };
    const [broken, paid, failed] = [
      await order(),
      await order(),
      await order(),
    ];
    const provider = ctx.app.get<PaymentProvider>(PAYMENT_PROVIDER);
    const original = provider.fetchOrderPayment;
    provider.fetchOrderPayment = async (id) => {
      if (id === broken.providerOrderId) throw new Error("timeout");
      if (id === paid.providerOrderId)
        return {
          status: "PAID",
          providerPaymentId: "rec-1",
          amountPaise: paid.totalPaise,
        };
      return id === failed.providerOrderId ? { status: "FAILED" } : null;
    };
    try {
      await ctx.app.get(JobRegistry).run("payments.reconcile", {});
      await ctx.app.get(JobRegistry).run("payments.reconcile", {});
    } finally {
      provider.fetchOrderPayment = original;
    }
    const status = async (id: string) =>
      (await prisma.order.findUniqueOrThrow({ where: { id } })).status;
    expect(await status(broken.id)).toBe("CREATED");
    expect(await status(paid.id)).toBe("PAID");
    expect(await status(failed.id)).toBe("FAILED");
    expect(await balance(company)).toBe(10);
  });
});

describe("promotions", () => {
  it("sells fixed products, uses plan slots first and ranks boosted above featured", async () => {
    const company = await makeCompany(ctx.app);
    const catalog = (await get(company, "/billing/catalog")).body.data;
    expect(
      catalog.promotions.map((p: any) => [p.code, p.pricePaise, p.days]),
    ).toEqual([
      ["FEATURED_7D", 149_900, 7],
      ["TOP_SEARCH_3D", 79_900, 3],
    ]);
    const boosted = await makeListing(company.companyId, { title: "Boosted" });
    const featured = await makeListing(company.companyId, {
      title: "Featured",
    });
    const pay = (orderId: string) =>
      api(ctx.app, "POST", `/api/v1/dev/fake-checkout/${orderId}/pay`);

    const order = await post(company, `/listings/${boosted}/promote`, {
      productCode: "TOP_SEARCH_3D",
    });
    expect(order.body.data).toMatchObject({
      viaPlan: false,
      order: { kind: "PROMOTION", taxablePaise: 79_900 },
    });
    // Taken offline before the payment arrives: what was paid for is still applied.
    await post(company, `/listings/${boosted}/revise`);
    await pay(order.body.data.order.id);
    const row = await prisma.listing.findUniqueOrThrow({
      where: { id: boosted },
    });
    expect(row.boostedUntil!.getTime()).toBeGreaterThan(
      Date.now() + 2.9 * 86_400_000,
    );
    await prisma.listing.update({
      where: { id: boosted },
      data: { status: "LIVE", acceptingApplications: true },
    });

    const { charge } = await subscribe(company);
    await charge(`pay-${crypto.randomUUID()}`);
    const slot = await post(company, `/listings/${featured}/promote`, {
      productCode: "FEATURED_7D",
    });
    expect(slot.body.data.viaPlan).toBe(true);
    expect(
      (await get(company, "/billing/subscriptions/current")).body.data
        .subscription.featuredRemaining,
    ).toBe(1);
    // The old endpoint means the 7-day product, whatever days it sends.
    const legacy = await post(company, `/listings/${featured}/feature`, {
      days: 30,
    });
    expect(legacy.body.data.viaPlan).toBe(true);
    const until = (
      await prisma.listing.findUniqueOrThrow({ where: { id: featured } })
    ).featuredUntil!;
    expect(until.getTime()).toBeLessThan(Date.now() + 14.1 * 86_400_000);
    const paid = await post(company, `/listings/${featured}/feature`, {
      days: 1,
    });
    expect(paid.body.data.order.taxablePaise).toBe(149_900);

    const talent = await makeTalent(ctx.app);
    const feed = (await get(talent, "/feed/collabs")).body.data.items;
    expect(feed[0]).toMatchObject({
      id: boosted,
      boosted: { isBoosted: true },
    });
    expect(feed[1].id).toBe(featured);

    await prisma.listing.updateMany({
      where: { id: { in: [boosted, featured] } },
      data: {
        boostedUntil: new Date(Date.now() - 1000),
        featuredUntil: new Date(Date.now() - 1000),
      },
    });
    await ctx.app.get(JobRegistry).run("featured.expire", {});
    expect(
      await prisma.listing.findUniqueOrThrow({ where: { id: boosted } }),
    ).toMatchObject({ boostedUntil: null, isFeatured: false });
    const other = await makeCompany(ctx.app);
    expect(
      (
        await post(other, `/listings/${featured}/promote`, {
          productCode: "FEATURED_7D",
        })
      ).status,
    ).toBe(404);
  });

  it("applies the chosen promotion on approval only when the plan covers it", async () => {
    const make = async (company: Company) =>
      makeListing(company.companyId, {
        status: "UNDER_REVIEW",
        publishedAt: null,
        promotionChoice: "FEATURED_7D",
      });
    const free = await makeCompany(ctx.app);
    const withPlan = await makeCompany(ctx.app);
    await (await subscribe(withPlan)).charge(`pay-${crypto.randomUUID()}`);
    const [a, b] = [await make(free), await make(withPlan)];
    for (const id of [a, b]) await post(admin, `/admin/listings/${id}/approve`);
    await ctx.drain();
    const row = (id: string) =>
      prisma.listing.findUniqueOrThrow({ where: { id } });
    expect(await row(a)).toMatchObject({
      isFeatured: false,
      promotionChoice: "FEATURED_7D",
    });
    expect(await row(b)).toMatchObject({
      isFeatured: true,
      promotionChoice: null,
    });
  });

  it("lets only pricing staff change products", async () => {
    const body = {
      labels: { en: "Top of search for 3 days" },
      days: 3,
      pricePaise: 89_900,
      active: true,
      sort: 1,
    };
    const put = (s: Session) =>
      api(ctx.app, "PUT", "/api/v1/admin/promotion-products/TOP_SEARCH_3D", {
        token: s.token,
        body,
      });
    expect((await put(support)).status).toBe(403);
    expect((await put(admin)).body.data.pricePaise).toBe(89_900);
    const company = await makeCompany(ctx.app);
    expect(
      (await get(company, "/billing/catalog")).body.data.promotions[1]
        .pricePaise,
    ).toBe(89_900);
    expect((await get(admin, "/admin/plans")).status).toBe(200);
  });
});

describe("entitlements", () => {
  it("exports need a plan and never contain contact details", async () => {
    const company = await makeCompany(ctx.app);
    const listingId = await makeListing(company.companyId);
    const talent = await makeTalent(ctx.app, {
      displayName: "=HYPERLINK(1)",
    });
    await prisma.socialAccount.create({
      data: {
        talentId: talent.talentId,
        platform: "INSTAGRAM",
        handle: "secret.handle",
        profileUrl: "https://instagram.com/secret.handle",
        followers: 5n,
      },
    });
    await applyTo(listingId, company.companyId, talent.talentId);
    const list = await post(company, "/shortlists", { name: "L" });
    await api(
      ctx.app,
      "PUT",
      `/api/v1/shortlists/${list.body.data.id}/items/${talent.talentId}`,
      { token: company.token, body: {} },
    );
    const paths = [
      `/listings/${listingId}/applicants/export`,
      `/shortlists/${list.body.data.id}/export`,
    ];
    for (const path of paths)
      expect((await get(company, path)).body.error?.code).toBe("PLAN_REQUIRED");
    await (await subscribe(company)).charge(`pay-${crypto.randomUUID()}`);
    const phone = (
      await prisma.member.findUniqueOrThrow({ where: { id: talent.memberId } })
    ).phoneE164 as string;
    for (const path of paths) {
      const { csv } = (await get(company, path)).body.data;
      expect(csv).toContain(`"'=HYPERLINK(1)"`);
      expect(csv).not.toContain("secret.handle");
      expect(csv).not.toContain(phone);
    }
    const other = await makeCompany(ctx.app);
    for (const path of paths) expect((await get(other, path)).status).toBe(404);
    // Verified client badge on cards.
    const viewer = await makeTalent(ctx.app);
    expect(
      (await get(viewer, `/listings/${listingId}`)).body.data.company
        .clientBadge,
    ).toBe(true);
  });

  it("reports response time, rate card date and notes", async () => {
    const company = await makeCompany(ctx.app, { credits: 10 });
    const talent = await makeTalent(ctx.app);
    const save = (note?: string) =>
      api(ctx.app, "PUT", "/api/v1/talent/me/creator", {
        token: talent.token,
        body: {
          nicheCodes: ["FASHION"],
          rateCard: [
            {
              deliverable: "IG_REEL",
              pricePaise: 100_000,
              ...(note ? { note } : {}),
            },
          ],
        },
      });
    await save("Includes 1 revision");
    const first = (
      await prisma.talentCreatorDetails.findUniqueOrThrow({
        where: { talentId: talent.talentId },
      })
    ).rateCardUpdatedAt;
    expect(first).not.toBeNull();
    await save("Includes 1 revision");
    const view = async () =>
      (await get(company, `/talent/${talent.talentId}`)).body.data;
    expect((await view()).creator).toMatchObject({
      rateCard: [{ note: "Includes 1 revision" }],
      rateCardUpdatedAt: first!.toISOString(),
    });
    expect((await view()).responseMinutes).toBeNull();
    const now = Date.now();
    for (const minutes of [10, 30, 500]) {
      const listingId = await makeListing(company.companyId);
      await prisma.chatThread.create({
        data: {
          listingId,
          companyId: company.companyId,
          talentId: talent.talentId,
          companyMemberId: company.memberId,
          talentMemberId: talent.memberId,
          refundDueAt: new Date(),
          firstCompanyMsgAt: new Date(now - minutes * 60_000),
          firstTalentReplyAt: new Date(now),
        },
      });
    }
    expect((await view()).responseMinutes).toBe(30);
  });
});

describe("admin billing", () => {
  it("summarises, searches and explains, for payment staff only", async () => {
    const company = await makeCompany(ctx.app, { credits: 5 });
    const pack = await prisma.creditPack.create({
      data: {
        code: "ADM_PACK",
        labels: { en: "Ten" },
        credits: 10,
        pricePaise: 100_000n,
      },
    });
    const order = await post(company, "/billing/orders", {
      kind: "CREDIT_PACK",
      itemId: pack.id,
    });
    await api(
      ctx.app,
      "POST",
      `/api/v1/dev/fake-checkout/${order.body.data.order.id}/pay`,
    );
    await ctx.drain();
    const listingId = await makeListing(company.companyId, {
      title: "Ledger post",
    });
    const talent = await makeTalent(ctx.app, { displayName: "Ledger Talent" });
    await applyTo(listingId, company.companyId, talent.talentId);
    await unlockChat(ctx.app, company, listingId, talent.talentId);
    const today = new Date(Date.now() + 330 * 60_000)
      .toISOString()
      .slice(0, 10);
    const range = { from: today, to: today };
    for (const path of [
      "/admin/billing/summary",
      "/admin/orders",
      "/admin/credits/ledger",
    ])
      expect((await get(support, path, range)).status).toBe(403);
    const summary = (await get(admin, "/admin/billing/summary", range)).body
      .data;
    expect(summary.packs.totalPaise).toBeGreaterThanOrEqual(118_000);
    expect(summary.subscriptions.count).toBeGreaterThan(0);
    expect(summary.promotions.count).toBeGreaterThan(0);

    const name = (
      await prisma.companyProfile.findUniqueOrThrow({
        where: { id: company.companyId },
      })
    ).companyName;
    const orders = (await get(admin, "/admin/orders", { q: name })).body.data
      .items;
    expect(orders[0]).toMatchObject({ companyName: name });
    const invoice = orders[0].invoice;
    expect(
      (await get(admin, "/admin/orders", { q: invoice.invoiceNumber })).body
        .data.items,
    ).toHaveLength(1);
    expect(
      (await get(admin, `/admin/invoices/${invoice.id}/pdf`)).body.data.url,
    ).toBeTruthy();
    expect(
      await prisma.auditLog.count({
        where: { action: "invoice.view", entityId: invoice.id },
      }),
    ).toBe(1);

    const ledger = async (query: Record<string, string>) =>
      (await get(admin, "/admin/credits/ledger", { q: name, ...query })).body
        .data.items;
    expect((await ledger({ movement: "OUT" }))[0]).toMatchObject({
      reason: "UNLOCK",
      companyName: name,
      subject: { talentName: "Ledger Talent", listingTitle: "Ledger post" },
    });
    expect((await ledger({ movement: "IN" }))[0]).toMatchObject({
      reason: "PURCHASE",
      subject: { amountPaise: 118_000 },
    });
    expect(await ledger({ reason: "PLAN_GRANT" })).toEqual([]);
    const own = (await get(company, "/credits/ledger")).body.data.items;
    expect(own[0].subject.talentName).toBe("Ledger Talent");
  });
});
