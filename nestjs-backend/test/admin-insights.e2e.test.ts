/** Leadership visibility: activity tracking, insights, errors, audit trail, timeline, app config. */
import { TelemetryService } from "../src/core/observability/telemetry.service";
import { JobRegistry } from "../src/core/queue/job-registry";
import {
  INSIGHT_VIEWS,
  InsightsService,
} from "../src/modules/admin/insights.service";
import { istDay, istMidnight } from "../src/modules/admin/insights.rules";
import { LifecycleProcessor } from "../src/modules/accounts/lifecycle.processor";
import { PlatformProcessor } from "../src/modules/platform/platform.processor";
import {
  applyTo,
  type Company,
  makeCompany,
  makeListing,
  makeTalent,
  type Talent,
} from "./fixtures";
import {
  api,
  closeContext,
  createTestContext,
  prisma,
  type Session,
  staffSession,
  type TestContext,
} from "./harness";

let ctx: TestContext;
let admin: Session;
let support: Session;
let company: Company;
let talent: Talent;
let listingId: string;

const get = (s: Session, url: string, query?: Record<string, string>) =>
  api(ctx.app, "GET", `/api/v1${url}`, { token: s.token, query });
const view = async (name: string, days = "30") => {
  const res = await get(admin, `/admin/insights/${name}`, { days });
  if (res.status !== 200) throw new Error(JSON.stringify(res.body));
  return res.body.data;
};
/** `touch` is fire-and-forget in the guard. */
const settled = async (check: () => Promise<boolean>) => {
  for (let i = 0; i < 50; i += 1) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Condition was not met in time");
};

beforeAll(async () => {
  ctx = await createTestContext();
  admin = await staffSession(ctx.app, "Admin");
  support = await staffSession(ctx.app, "Support");
  company = await makeCompany(ctx.app, { credits: 3 });
  talent = await makeTalent(ctx.app);
  listingId = await makeListing(company.companyId, {
    submittedAt: new Date(Date.now() - 2 * 3_600_000),
    publishedAt: new Date(Date.now() - 3_600_000),
  });
  await applyTo(listingId, company.companyId, talent.talentId, {
    reviewedAt: new Date(),
    shortlistedAt: new Date(),
  });
  await makeListing(company.companyId, {
    title: "Nobody applied",
    publishedAt: new Date(Date.now() - 9 * 86_400_000),
  });
  const order = (data: Record<string, unknown>) =>
    prisma.order.create({
      data: {
        companyId: company.companyId,
        kind: "CREDIT_PACK",
        itemRef: "pack",
        taxablePaise: 100_00n,
        cgstPaise: 9_00n,
        sgstPaise: 9_00n,
        igstPaise: 0n,
        totalPaise: 118_00n,
        provider: "fake",
        idempotencyKey: crypto.randomUUID(),
        billingSnapshot: {},
        ...data,
      },
    });
  await order({ status: "PAID", fulfilledAt: new Date() });
  await order({ status: "FAILED", failureReason: "Card declined" });
});
afterAll(closeContext);

test("activity is recorded once per member, IST day and client", async () => {
  for (let i = 0; i < 3; i += 1) await get(talent, "/me");
  const days = () =>
    prisma.memberActivityDay.findMany({ where: { memberId: talent.memberId } });
  await settled(async () => (await days()).length > 0);
  const rows = await days();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ client: "MOBILE" });
  expect(rows[0]?.day.toISOString().slice(0, 10)).toBe(istDay());
});

test("every view answers for every period, and only with analytics.read", async () => {
  for (const name of INSIGHT_VIEWS) {
    for (const days of ["7", "30", "90", "365"]) await view(name, days);
    expect((await get(support, `/admin/insights/${name}`)).status).toBe(403);
    expect((await get(company, `/admin/insights/${name}`)).status).toBe(403);
  }
  expect((await get(admin, "/admin/insights/nope")).status).toBe(422);
  expect(
    (await get(admin, "/admin/insights/revenue", { days: "5" })).status,
  ).toBe(422);
});

test("figures match what happened", async () => {
  const insights = ctx.app.get(InsightsService);
  const cacheless = async (name: (typeof INSIGHT_VIEWS)[number]) => {
    const redis = (insights as any).cache;
    await redis.del(`admin:insights:${name}:30`);
    return view(name);
  };
  await get(company, "/me");
  await settled(
    async () =>
      (await prisma.memberActivityDay.count({
        where: { memberId: company.memberId },
      })) > 0,
  );

  const engagement = await cacheless("engagement");
  expect(engagement.trackingSince).toBe(istDay());
  expect(engagement.talent).toMatchObject({ dau: 1, wau: 1, mau: 1 });
  expect(engagement.company.mau).toBe(1);
  // Staff activity is tracked but is not platform usage.
  expect(engagement.all.mau).toBe(2);
  expect(engagement.clients).toEqual([{ client: "MOBILE", members: 2 }]);

  const funnels = await cacheless("funnels");
  expect(
    Object.fromEntries(funnels.talent.map((s: any) => [s.key, s.value])),
  ).toEqual({
    signed_up: 1,
    onboarded: 1,
    verified: 1,
    applied: 1,
    shortlisted: 1,
    selected: 0,
  });
  expect(
    Object.fromEntries(funnels.company.map((s: any) => [s.key, s.value])),
  ).toMatchObject({ signed_up: 1, verified: 1, post_live: 1, paid: 1 });

  const marketplace = await cacheless("marketplace");
  expect(marketplace.posts).toEqual([
    expect.objectContaining({
      type: "COLLAB",
      published: 2,
      withApplicants: 1,
      withApplicantsRate: 50,
      applicationsPerPost: 0.5,
    }),
  ]);
  expect(marketplace.applications).toMatchObject({ total: 1, openedRate: 100 });
  expect(marketplace.staleLivePosts).toEqual([
    expect.objectContaining({ title: "Nobody applied" }),
  ]);
  expect(
    marketplace.categories.find((c: any) => c.code === "ACTOR"),
  ).toMatchObject({ talent: 1, posts: 2, applications: 1 });

  const revenue = await cacheless("revenue");
  expect(revenue).toMatchObject({ grossPaise: 118_00, netPaise: 100_00 });
  expect(revenue.checkout).toMatchObject({
    paid: 1,
    failed: 1,
    successRate: 50,
    failureReasons: [{ reason: "Card declined", orders: 1 }],
  });
  expect(revenue.customers).toMatchObject({
    payers: 1,
    firstTime: 1,
    repeat: 0,
    paidConversion: 100,
  });
  expect(revenue.credits.outstanding).toBe(3);
  expect(revenue.topCompanies[0]).toMatchObject({
    memberId: company.memberId,
    netPaise: 100_00,
  });

  const adoption = await cacheless("adoption");
  const feature = (key: string) =>
    adoption.features.find((f: any) => f.key === key);
  expect(feature("apply")).toMatchObject({ users: 1, adoption: 100 });
  expect(feature("credit_pack")).toMatchObject({ users: 1, adoption: 100 });
  expect(feature("negotiation")).toMatchObject({ users: 0, adoption: 0 });
});

test("a post reports its own performance", async () => {
  const res = await get(support, `/admin/listings/${listingId}/performance`);
  expect(res.body.data).toMatchObject({
    applications: 1,
    opened: 1,
    shortlisted: 1,
    selected: 0,
  });
});

test("the metrics rollup counts IST days", async () => {
  const midnight = istMidnight(istDay()).getTime();
  const at = (ms: number) =>
    prisma.member.create({
      data: {
        username: `m${Math.random().toString(36).slice(2, 12)}`,
        firstName: "Edge",
        accountType: "TALENT",
        createdAt: new Date(ms),
      },
    });
  const signups = async (day: string) => {
    await ctx.app.get(PlatformProcessor).rollup(0);
    await ctx.app.get(PlatformProcessor).rollup(1);
    const row = await prisma.dailyMetric.findUnique({
      where: {
        day_metric_dimension: {
          day: new Date(day),
          metric: "signups",
          dimension: "TALENT",
        },
      },
    });
    return Number(row?.value ?? 0);
  };
  const today = istDay();
  const yesterday = istDay(new Date(midnight - 1000));
  const before = [await signups(today), await signups(yesterday)];
  await at(midnight);
  await at(midnight - 1);
  expect([await signups(today), await signups(yesterday)]).toEqual(
    before.map((n) => n + 1),
  );
  const metric = async (name: string, dimension = "") =>
    Number(
      (
        await prisma.dailyMetric.findFirst({
          where: { metric: name, dimension, day: new Date(today) },
        })
      )?.value ?? -1,
    );
  expect(await metric("active_members", "TALENT")).toBe(1);
  expect(await metric("active_by_client", "MOBILE")).toBe(2);
  expect(await metric("credits_outstanding")).toBe(3);
});

test("errors are grouped, resolvable, reopen on recurrence and hide personal data", async () => {
  const telemetry = ctx.app.get(TelemetryService);
  const fail = (n: number) =>
    telemetry.error({
      source: "API",
      location: "GET /api/v1/boom",
      error: new Error(`Mail to ravi${n}@x.in failed after ${n}000 ms`),
      code: "INTERNAL_ERROR",
      requestId: `req-${n}`,
    });
  fail(1);
  fail(2);
  await telemetry.flush();
  const open = async () =>
    (await get(admin, "/admin/system/errors")).body.data.items;
  const [row] = await open();
  expect(row).toMatchObject({
    location: "GET /api/v1/boom",
    count: 2,
    lastRequestId: "req-2",
  });
  expect(JSON.stringify(row)).not.toContain("ravi");
  expect(
    Number(
      (
        await prisma.dailyMetric.findFirstOrThrow({
          where: { metric: "errors", dimension: "API" },
        })
      ).value,
    ),
  ).toBe(2);

  const resolve = (s: Session) =>
    api(
      ctx.app,
      "POST",
      `/api/v1/admin/system/errors/${row.fingerprint}/resolve`,
      { token: s.token, body: {} },
    );
  expect((await resolve(support)).status).toBe(403);
  expect((await resolve(admin)).status).toBe(200);
  expect((await resolve(admin)).status).toBe(404);
  expect(await open()).toEqual([]);
  expect(
    (await get(admin, "/admin/system/errors", { status: "resolved" })).body.data
      .items,
  ).toHaveLength(1);
  fail(3);
  await telemetry.flush();
  expect((await open())[0]).toMatchObject({ count: 3, resolvedAt: null });
});

test("health and alerts are for Super Admins", async () => {
  const health = (await get(admin, "/admin/system/health")).body.data;
  expect(health.services).toMatchObject({
    redisCache: true,
    redisQueue: true,
    storage: true,
  });
  const keys = health.alerts.map((a: any) => a.key);
  expect(keys).toEqual(expect.arrayContaining(["errors", "stale-listings"]));
  expect(JSON.stringify(health)).not.toMatch(/secret|redis:\/\/|postgres/i);
  for (const path of ["health", "errors", "events"])
    expect((await get(support, `/admin/system/${path}`)).status).toBe(403);
});

test("platform events never expose their payload", async () => {
  await prisma.outboxEvent.create({
    data: {
      eventType: "support.opened",
      aggregateType: "support_thread",
      aggregateId: "t1",
      payload: { token: "super-secret" },
    },
  });
  const res = await get(admin, "/admin/system/events", {
    type: "support.opened",
  });
  expect(res.body.data.items[0]).toMatchObject({
    eventType: "support.opened",
    aggregateId: "t1",
  });
  expect(res.raw).not.toContain("super-secret");
});

test("staff sign-ins and failures are audited and filterable", async () => {
  const logs = async (query: Record<string, string>) =>
    (await get(admin, "/admin/audit-logs", query)).body.data.items;
  const [signIn] = await logs({
    action: "staff.sign_in",
    actorId: admin.memberId,
  });
  expect(signIn).toMatchObject({
    actorName: "Admin",
    entityId: admin.memberId,
  });
  const member = await prisma.member.findUniqueOrThrow({
    where: { id: support.memberId },
  });
  await api(ctx.app, "POST", "/api/v1/auth/sign-in", {
    body: { identifier: member.email, password: "Wrong!Passw0rd#1" },
  });
  expect((await logs({ action: "staff.sign_in_failed" }))[0]).toMatchObject({
    entityId: support.memberId,
    actorMemberId: null,
  });
  expect(
    (await logs({ action: "staff." })).every((r: any) =>
      r.action.startsWith("staff."),
    ),
  ).toBe(true);
  const today = istDay();
  expect((await logs({ from: today, to: today })).length).toBeGreaterThan(0);
  expect(await logs({ to: "2020-01-01" })).toEqual([]);
});

test("a member's timeline is complete, paged, filterable and audited", async () => {
  const path = `/admin/users/${company.memberId}/activity`;
  const all: any[] = [];
  let cursor: string | undefined;
  do {
    const page = (
      await get(admin, path, { limit: "2", ...(cursor ? { cursor } : {}) })
    ).body.data;
    all.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  expect(new Set(all.map((e) => e.key)).size).toBe(all.length);
  expect(all.map((e) => e.at)).toEqual(
    [...all.map((e) => e.at)].sort().reverse(),
  );
  expect(all.map((e) => e.title)).toEqual(
    expect.arrayContaining([
      "Account created",
      "Active on mobile",
      "Post went live: Festive campaign",
      "Paid INR 118",
    ]),
  );
  const payments = (await get(admin, path, { kind: "PAYMENT" })).body.data
    .items;
  expect(payments.every((e: any) => e.kind === "PAYMENT")).toBe(true);
  expect(payments).toHaveLength(3);
  expect(
    await prisma.auditLog.count({
      where: { action: "users.activity.read", entityId: company.memberId },
    }),
  ).toBe(2);
  expect((await get(talent, path)).status).toBe(403);
  expect(
    (await get(admin, `/admin/users/${crypto.randomUUID()}/activity`)).status,
  ).toBe(404);
});

test("app config can set and clear values", async () => {
  const put = (body: unknown) =>
    api(ctx.app, "PUT", "/api/v1/admin/app-config", {
      token: admin.token,
      body,
    });
  expect((await put({ min_version_android: "1.2.0" })).status).toBe(200);
  const cleared = await put({ min_version_android: null });
  expect(cleared.status).toBe(200);
  expect(cleared.body.data.min_version_android).toBeUndefined();
});

test("retention deletes old telemetry, and account deletion the activity history", async () => {
  await prisma.memberActivityDay.create({
    data: {
      memberId: talent.memberId,
      day: new Date(Date.now() - 401 * 86_400_000),
      client: "WEB",
    },
  });
  await ctx.app.get(JobRegistry).run("outbox.cleanup", {});
  expect(
    await prisma.memberActivityDay.count({
      where: { memberId: talent.memberId, client: "WEB" },
    }),
  ).toBe(0);
  await prisma.member.update({
    where: { id: talent.memberId },
    data: { status: "PENDING_DELETION" },
  });
  await prisma.accountDeletionRequest.create({
    data: { memberId: talent.memberId, scheduledFor: new Date() },
  });
  await ctx.app.get(LifecycleProcessor).anonymise(talent.memberId);
  expect(
    await prisma.memberActivityDay.count({
      where: { memberId: talent.memberId },
    }),
  ).toBe(0);
});
