/** Phase 6: staff queues, reports, users, search, alerts, profile, representative ID, leads. */
import { generateSync } from "otplib";
import sharp from "sharp";
import { RedisService } from "../src/core/redis/redis.service";
import { JobRegistry } from "../src/core/queue/job-registry";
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
  STAFF_PASSWORD,
  staffSession,
  type TestContext,
  uploadMedia,
} from "./harness";

let ctx: TestContext;
let admin: Awaited<ReturnType<typeof staffSession>>;
/** A role that opens nothing but the dashboard. */
let limited: Session;
let reviewer: Session;
let city: number;

beforeAll(async () => {
  ctx = await createTestContext();
  city = (await prisma.city.findFirstOrThrow()).id;
  admin = await staffSession(ctx.app, "Admin");
  const role = async (sections: string[]) =>
    staffSession(
      ctx.app,
      "Support",
      (
        await prisma.staffRole.create({
          data: { name: `R${Math.random()}`, sections },
        })
      ).id,
    );
  limited = await role(["dashboard"]);
  reviewer = await role(["verifications", "reports"]);
});
afterAll(closeContext);

const get = (s: Session, url: string, query?: Record<string, string>) =>
  api(ctx.app, "GET", `/api/v1${url}`, { token: s.token, query });
const post = (s: Session, url: string, body: unknown = {}) =>
  api(ctx.app, "POST", `/api/v1${url}`, {
    token: s.token,
    body,
    headers: idem(),
  });
const jpeg = () =>
  sharp({
    create: { width: 300, height: 300, channels: 3, background: "#555" },
  })
    .jpeg()
    .toBuffer();
const document = async (s: Session) =>
  uploadMedia(ctx, s, {
    kind: "KYC_DOC",
    mime: "image/jpeg",
    body: await jpeg(),
  });

describe("representative ID", () => {
  const submit = async (c: Company, docMediaId: string) =>
    post(c, "/company/me/representative-id", {
      docType: "PAN",
      idLast4: "234f",
      docMediaId,
    });

  it("is reviewed by staff, private to its company, and purged", async () => {
    const company = await makeCompany(ctx.app);
    const other = await makeCompany(ctx.app);
    const doc = await document(company);
    expect(
      (await get(company, "/company/me/representative-id")).body.data,
    ).toBeNull();
    expect((await submit(other, doc)).status).not.toBe(201);
    expect((await get(other, `/media/${doc}`)).status).toBe(404);
    const created = await submit(company, doc);
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      status: "PENDING",
      idLast4: "234F",
    });
    expect((await submit(company, doc)).body.error?.code).toBe(
      "VERIFICATION_ALREADY_OPEN",
    );
    const id = created.body.data.id;
    const path = `/admin/verifications/representatives/${id}`;
    expect((await get(limited, path)).status).toBe(403);
    const detail = (await get(reviewer, path)).body.data;
    expect(detail.documents[0]).toMatchObject({ id: doc, readable: true });
    expect(detail.documents[0].sizeBytes).toBeGreaterThan(0);
    expect(
      (await post(reviewer, `${path}/reject`, { reason: "Blurred photo" })).body
        .data.status,
    ).toBe("REJECTED");
    expect(
      (await get(company, "/company/me/representative-id")).body.data.reason,
    ).toBe("Blurred photo");
    await ctx.drain();
    expect(
      await prisma.notification.count({
        where: { memberId: company.memberId, type: "company.rep_id_rejected" },
      }),
    ).toBe(1);
    const again = await submit(company, await document(company));
    expect(
      (
        await post(
          reviewer,
          `/admin/verifications/representatives/${again.body.data.id}/approve`,
        )
      ).body.data.status,
    ).toBe("APPROVED");
    expect((await submit(company, doc)).body.error?.code).toBe(
      "ALREADY_VERIFIED",
    );
    await prisma.companyRepresentativeId.updateMany({
      data: { reviewedAt: new Date(Date.now() - 3 * 365 * 86_400_000) },
    });
    await ctx.app.get(JobRegistry).run("kyc.retention", {});
    expect(
      (
        await prisma.companyRepresentativeId.findUniqueOrThrow({
          where: { id },
        })
      ).documentsPurgedAt,
    ).not.toBeNull();
  });
});

describe("verification queues", () => {
  it("searches, sorts and filters every queue", async () => {
    const t = await makeTalent(ctx.app, {
      displayName: "Queue Person",
      categoryCodes: ["ACTOR"],
      kycStatus: "NOT_SUBMITTED",
    });
    const submitted = await post(t, "/kyc/submissions", {
      subject: "SELF",
      docType: "PAN",
      idLast4: "123A",
      docMediaIds: [await document(t)],
    });
    const id = submitted.body.data.id as string;
    const list = async (query: Record<string, string>) =>
      (await get(reviewer, "/admin/verifications/kyc", query)).body.data.items;
    expect((await list({ q: "queue pers" }))[0]).toMatchObject({
      id,
      name: "Queue Person",
      categoryCodes: ["ACTOR"],
      hasSelfie: false,
      documentsCount: 1,
    });
    expect(
      (await list({ q: `VRF-${id.slice(0, 8).toUpperCase()}` })).map(
        (r: any) => r.id,
      ),
    ).toContain(id);
    expect(await list({ q: "nobody here" })).toEqual([]);
    expect(await list({ status: "APPROVED", q: "Queue" })).toEqual([]);
    expect(await list({ sort: "newest", q: "Queue" })).toHaveLength(1);
    for (const type of ["companies", "kyc", "minors", "representatives"]) {
      expect((await get(reviewer, `/admin/verifications/${type}`)).status).toBe(
        200,
      );
      expect((await get(limited, `/admin/verifications/${type}`)).status).toBe(
        403,
      );
    }
    const detail = (await get(reviewer, `/admin/verifications/kyc/${id}`)).body
      .data;
    expect(detail.record.talent).toMatchObject({
      displayName: "Queue Person",
      isMinor: false,
    });
    expect(detail.record).not.toHaveProperty("faceMatchScore");
    await ctx.drain();
    const alerts = (memberId: string) =>
      prisma.notification.count({
        where: { memberId, type: "admin.kyc_submitted" },
      });
    expect(await alerts(admin.memberId)).toBe(1);
    expect(await alerts(reviewer.memberId)).toBe(1);
    expect(await alerts(limited.memberId)).toBe(0);
  });

  it("shows guardian contact and a generated, audited consent", async () => {
    const t = await makeTalent(ctx.app, {
      isMinor: true,
      displayName: "Chinna",
    });
    const kyc = async (subject: "GUARDIAN" | "CHILD") =>
      (
        await prisma.kycSubmission.create({
          data: {
            memberId: t.memberId,
            subject,
            docType: "AADHAAR",
            idLast4: "1111",
            docMediaIds: [],
          },
        })
      ).id;
    await prisma.guardianConsent.create({
      data: {
        talentId: t.talentId,
        guardianName: "Lakshmi",
        relationship: "PARENT",
        guardianKycId: await kyc("GUARDIAN"),
        childKycId: await kyc("CHILD"),
        relationshipProofMediaId: crypto.randomUUID(),
        consentTextVersion: 1,
      },
    });
    const row = (
      await get(reviewer, "/admin/verifications/minors", { q: "chinna" })
    ).body.data.items[0];
    expect(row).toMatchObject({
      childName: "Chinna",
      documentsCount: 4,
      documentsRequired: 4,
    });
    const path = `/admin/verifications/minors/${t.talentId}`;
    expect((await get(reviewer, path)).body.data.record.guardian).toMatchObject(
      { name: "Lakshmi", phone: t.phone },
    );
    const pdf = (await get(reviewer, `${path}/consent.pdf`)).body.data;
    expect(
      Buffer.from(pdf.contentBase64, "base64").subarray(0, 5).toString(),
    ).toBe("%PDF-");
    expect((await get(limited, `${path}/consent.pdf`)).status).toBe(403);
    expect(
      await prisma.auditLog.count({
        where: { entityType: "guardian_consent", entityId: t.talentId },
      }),
    ).toBe(2);
  });
});

describe("reports", () => {
  it("names both sides, searches, sorts and alerts on high priority", async () => {
    const company = await makeCompany(ctx.app, { credits: 5 });
    const listingId = await makeListing(company.companyId, {
      title: "Odd campaign",
    });
    const talent = await makeTalent(ctx.app, { displayName: "Vikram Rao" });
    await applyTo(listingId, company.companyId, talent.talentId);
    const thread = (
      await unlockChat(ctx.app, company, listingId, talent.talentId)
    ).body.data.thread;
    const message = await post(company, `/chat/threads/${thread.id}/messages`, {
      clientMsgId: crypto.randomUUID(),
      text: "Pay me on 9848022222 now",
    });
    const report = (targetType: string, targetId: string, reason: string) =>
      post(talent, "/reports", {
        targetType,
        targetId,
        reason,
        details: "call 9848022222",
      });
    await report("MESSAGE", message.body.data.id, "SCAM");
    await report("LISTING", listingId, "SPAM");
    await report("COMPANY", company.companyId, "OTHER");
    const list = async (query: Record<string, string>) =>
      (await get(reviewer, "/admin/reports", query)).body.data.items;
    const all = await list({ q: "Vikram" });
    expect(all.map((r: any) => r.targetLabel)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^Vikram Rao → Lens Studio/),
        "Campaign: Odd campaign",
        expect.stringMatching(/^Profile: Lens Studio/),
      ]),
    );
    expect(all[0].priority).toBe(1);
    expect(JSON.stringify(all)).not.toContain("9848022222");
    expect(await list({ source: "LISTING,PROFILE", q: "Vikram" })).toHaveLength(
      2,
    );
    expect((await list({ sort: "newest", q: "Vikram" }))[0].targetType).toBe(
      "MEMBER",
    );
    expect((await list({ sort: "oldest", q: "Vikram" }))[0].targetType).toBe(
      "MESSAGE",
    );
    expect(await list({ q: "scam" })).toHaveLength(1);
    const first = await get(reviewer, "/admin/reports", {
      limit: "2",
      sort: "newest",
    });
    const second = await get(reviewer, "/admin/reports", {
      limit: "2",
      sort: "newest",
      cursor: first.body.data.nextCursor,
    });
    expect(second.body.data.items[0].id).not.toBe(first.body.data.items[1].id);
    await prisma.report.updateMany({ data: { status: "RESOLVED" } });
    expect(await list({})).toEqual([]);
    expect((await list({ status: "ALL" })).length).toBeGreaterThanOrEqual(3);
    expect((await get(limited, "/admin/reports")).status).toBe(403);
    await ctx.drain();
    expect(
      await prisma.notification.count({
        where: {
          memberId: reviewer.memberId,
          type: "admin.report_high_priority",
        },
      }),
    ).toBe(1);
  });
});

describe("users, dashboard and search", () => {
  it("fills the new columns and filters", async () => {
    const t = await makeTalent(ctx.app, {
      displayName: "Columns Talent",
      cityId: city,
    });
    const company = await makeCompany(ctx.app, { credits: 7 });
    await makeListing(company.companyId);
    const users = async (query: Record<string, string>) =>
      (await get(admin, "/admin/users", query)).body.data.items;
    const row = (await users({ q: "Columns Talent" }))[0];
    expect(row.talent).toMatchObject({
      cityId: city,
      badges: ["ID"],
      applicationsCount: 0,
    });
    expect(
      (await users({ type: "COMPANY", limit: "100" })).find(
        (r: any) => r.id === company.memberId,
      ).company,
    ).toMatchObject({ credits: 7, campaignsCount: 1, planLabel: null });
    expect(
      (await users({ city: String(city), limit: "100" })).map((r: any) => r.id),
    ).toContain(t.memberId);
    expect(
      (await users({ q: "Columns Talent", verified: "false" })).length,
    ).toBe(0);
    expect(
      (await users({ q: "Columns Talent", verified: "true" })).length,
    ).toBe(1);
    const detail = (await get(admin, `/admin/users/${t.memberId}`)).body.data;
    expect(detail.talentDetail).toMatchObject({
      displayName: "Columns Talent",
    });
    expect(
      (await get(admin, `/admin/users/${company.memberId}`)).body.data
        .companyDetail,
    ).toMatchObject({ listingsCount: 1 });
    await post(admin, `/admin/users/${t.memberId}/suspend`, {
      reason: "Spam messages",
      days: 7,
    });
    expect((await users({ status: "SUSPENDED" }))[0]).toMatchObject({
      statusReason: "Spam messages",
      actionedBy: "Admin",
    });
  });

  it("reports trends, urgency and the revenue target", async () => {
    const put = (s: Session, paise: number | null) =>
      api(ctx.app, "PUT", "/api/v1/admin/revenue-target", {
        token: s.token,
        body: { paise },
      });
    expect((await put(limited, 1)).status).toBe(403);
    expect((await put(admin, 50_000_000)).status).toBe(200);
    const data = (await get(limited, "/admin/dashboard")).body.data;
    expect(data.revenueTargetPaise).toBe(50_000_000);
    expect(data.trends.talent.current).toBeGreaterThan(0);
    expect(data.trends.campaignsThisWeek).toBeGreaterThan(0);
    expect(data.urgent).toHaveProperty("highPriorityReports");
    expect((await put(admin, null)).body.data.revenueTargetPaise).toBeNull();
  });

  it("never returns a group the role cannot open", async () => {
    const company = await makeCompany(ctx.app);
    await makeListing(company.companyId, { title: "Zebra campaign" });
    await makeTalent(ctx.app, { displayName: "Zebra Person" });
    const search = async (s: Session) =>
      (await get(s, "/admin/search", { q: "zebra" })).body.data;
    const full = await search(admin);
    expect(full.users[0].name).toBe("Zebra Person");
    expect(full.listings[0].title).toBe("Zebra campaign");
    expect(await search(limited)).toEqual({
      users: [],
      reports: [],
      payments: [],
      listings: [],
    });
    const some = await search(reviewer);
    expect(some.users).toEqual([]);
    expect(some.listings).toEqual([]);
    const member = await makeTalent(ctx.app);
    expect((await get(member, "/admin/search", { q: "zebra" })).status).toBe(
      403,
    );
  });
});

describe("staff preferences and summary", () => {
  it("staff choose alert emails; members keep their own list", async () => {
    const own = (await get(admin, "/me/notification-preferences")).body.data
      .items;
    expect(own.map((i: any) => `${i.channel}:${i.category}`)).toEqual([
      "EMAIL:STAFF_VERIFICATION",
      "EMAIL:STAFF_LISTING",
      "EMAIL:STAFF_REPORT",
      "EMAIL:STAFF_PAYMENT",
      "EMAIL:STAFF_SUMMARY",
    ]);
    const put = (s: Session, category: string) =>
      api(ctx.app, "PUT", "/api/v1/me/notification-preferences", {
        token: s.token,
        body: { items: [{ channel: "EMAIL", category, enabled: false }] },
      });
    const member = await makeTalent(ctx.app);
    expect(
      (await get(member, "/me/notification-preferences")).body.data.items,
    ).toHaveLength(21);
    expect((await put(member, "STAFF_SUMMARY")).status).toBe(422);
    expect((await put(admin, "MATCHES")).status).toBe(422);
    expect((await put(reviewer, "STAFF_SUMMARY")).status).toBe(200);

    ctx.emails.length = 0;
    await ctx.app.get(JobRegistry).run("admin.daily_summary", {});
    await ctx.drain();
    const mail = async (s: Session) => {
      const { email } = await prisma.member.findUniqueOrThrow({
        where: { id: s.memberId },
      });
      return ctx.emails.find((e) => e.to === email);
    };
    expect(JSON.stringify(await mail(admin))).toContain("Revenue yesterday");
    expect(JSON.stringify(await mail(limited))).not.toContain(
      "Revenue yesterday",
    );
    expect(await mail(reviewer)).toBeUndefined();
  });
});

async function clearReauth() {
  const redis = ctx.app.get(RedisService);
  const keys = await redis.cache.keys(redis.key("reauth", "*"));
  if (keys.length) await redis.cache.del(...keys);
}

describe("staff profile", () => {
  const codeFrom = (to: string) => {
    const mail = ctx.emails.filter((e) => e.to === to).at(-1);
    return /\b(\d{6})\b/.exec(mail?.text ?? mail?.html ?? "")?.[1];
  };

  it("changes the phone and, with both factors, the email", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const old = (
      await prisma.member.findUniqueOrThrow({ where: { id: staff.memberId } })
    ).email as string;
    const phone = await api(ctx.app, "PATCH", "/api/v1/admin/me", {
      token: staff.token,
      body: { phone: "+919848022222" },
    });
    expect(phone.body.data.phone).toBe("+919848022222");
    expect(
      (await prisma.member.findUniqueOrThrow({ where: { id: staff.memberId } }))
        .phoneE164,
    ).toBeNull();
    // The email change is behind re-authentication (T11): sign-in counts, a lapse asks again.
    const start = (body: Record<string, unknown> = {}) =>
      post(staff, "/admin/me/email", {
        newEmail: "moved@example.test",
        ...body,
      });
    await clearReauth();
    expect((await start()).body.error?.code).toBe("REAUTH_REQUIRED");
    await prisma.member.update({
      where: { id: staff.memberId },
      data: { mfaLastTimeStep: null },
    });
    expect(
      (
        await api(ctx.app, "POST", "/api/v1/auth/reauth", {
          token: staff.token,
          body: {
            password: STAFF_PASSWORD,
            code: generateSync({ secret: staff.secret }),
          },
        })
      ).status,
    ).toBe(200);
    ctx.emails.length = 0;
    expect((await start()).status).toBe(200);
    await ctx.drain();
    const code = codeFrom("moved@example.test") as string;
    expect(code).toMatch(/^\d{6}$/);
    const confirm = (value: string) =>
      post(staff, "/admin/me/email/confirm", { code: value });
    const wrong = code === "111111" ? "222222" : "111111";
    for (let i = 0; i < 4; i += 1)
      expect((await confirm(wrong)).status).toBe(401);
    expect((await confirm(code)).body.data.email).toBe("moved@example.test");
    expect((await confirm(code)).status).toBe(401);
    await ctx.drain();
    expect(ctx.emails.some((e) => e.to === old)).toBe(true);
  });

  it("cannot be brute forced and does not reveal taken addresses", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const start = (newEmail: string) =>
      post(staff, "/admin/me/email", { newEmail });
    const taken = (
      await prisma.member.findUniqueOrThrow({ where: { id: admin.memberId } })
    ).email as string;
    ctx.emails.length = 0;
    const response = await start(taken);
    expect(response.status).toBe(200);
    await ctx.drain();
    expect(ctx.emails).toHaveLength(0);
    expect(
      (await post(staff, "/admin/me/email/confirm", { code: "123456" })).status,
    ).toBe(401);
    await start("fresh@example.test");
    for (let i = 0; i < 6; i += 1)
      await post(staff, "/admin/me/email/confirm", { code: "000001" });
    await ctx.drain();
    const code = codeFrom("fresh@example.test") as string;
    expect(
      (await post(staff, "/admin/me/email/confirm", { code })).status,
    ).toBe(401);
    const member = await makeTalent(ctx.app);
    expect((await get(member, "/admin/me")).status).toBe(403);
  });
});

describe("company chats", () => {
  it("shows talent photos and shortlisted leads without a conversation", async () => {
    const company = await makeCompany(ctx.app, { credits: 5 });
    const listingId = await makeListing(company.companyId);
    const [a, b] = await Promise.all([
      makeTalent(ctx.app),
      makeTalent(ctx.app),
    ]);
    const photo = await uploadMedia(ctx, a, {
      kind: "PROFILE_PHOTO",
      mime: "image/jpeg",
      body: await jpeg(),
    });
    await prisma.talentProfile.update({
      where: { id: a.talentId },
      data: { profilePhotoMediaId: photo },
    });
    for (const t of [a, b])
      await applyTo(listingId, company.companyId, t.talentId, {
        status: "SHORTLISTED",
        shortlistedAt: new Date(),
      });
    await unlockChat(ctx.app, company, listingId, a.talentId);
    const threads = (await get(company, "/chat/threads")).body.data.items;
    expect(threads[0].talent.photo.id).toBe(photo);
    const leads = (await get(company, "/chat/leads")).body.data.items;
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({
      talentId: b.talentId,
      listing: { id: listingId },
      cost: 1,
    });
    expect((await get(a, "/chat/leads")).status).toBe(403);
    expect(
      (await get(a, "/chat/threads")).body.data.items[0].talent,
    ).not.toHaveProperty("photo");
    const other = await makeCompany(ctx.app);
    expect((await get(other, "/chat/leads")).body.data.items).toEqual([]);
  });
});
