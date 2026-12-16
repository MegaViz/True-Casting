import crypto from "node:crypto";
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { DiscoveryService, Reflector } from "@nestjs/core";
import { IS_PUBLIC_KEY } from "../src/common/decorators/public.decorator";
import { RATE_LIMIT_KEY } from "../src/common/decorators/rate-limit.decorator";
import { ROLES_KEY } from "../src/common/decorators/roles.decorator";
import { REQUIRE_TRUSTED_ORIGIN_KEY } from "../src/common/decorators/trusted-origin.decorator";
import { JobRegistry } from "../src/core/queue/job-registry";
import { JOBS, type JobName } from "../src/core/queue/queues";
import { LifecycleProcessor } from "../src/modules/accounts/lifecycle.processor";
import { PlatformProcessor } from "../src/modules/platform/platform.processor";
import {
  api,
  closeContext,
  createTestContext,
  nextIp,
  prisma,
  signInPhone,
  staffSession,
  type TestContext,
} from "./harness";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(closeContext);

interface RouteInfo {
  path: string;
  method: string;
  roles?: string[];
  isPublic?: boolean;
  rateLimits?: string[];
  trustedOrigin?: boolean;
}

function routes(): RouteInfo[] {
  const discovery = ctx.app.get(DiscoveryService);
  const reflector = ctx.app.get(Reflector);
  const out: RouteInfo[] = [];
  const methods = [
    "GET",
    "POST",
    "PUT",
    "DELETE",
    "PATCH",
    "ALL",
    "OPTIONS",
    "HEAD",
  ];
  for (const wrapper of discovery.getControllers()) {
    const type = wrapper.metatype as
      | (new (
          ...args: never[]
        ) => unknown)
      | undefined;
    if (!type?.prototype) continue;
    const base = [Reflect.getMetadata(PATH_METADATA, type)].flat()[0] ?? "";
    for (const key of Object.getOwnPropertyNames(type.prototype)) {
      const handler = type.prototype[key];
      const methodIndex =
        typeof handler === "function"
          ? Reflect.getMetadata(METHOD_METADATA, handler)
          : undefined;
      if (methodIndex === undefined) continue;
      const targets = [handler, type];
      out.push({
        path: `/${base}/${[Reflect.getMetadata(PATH_METADATA, handler)].flat()[0]}`.replace(
          /\/+/g,
          "/",
        ),
        method: methods[methodIndex] as string,
        roles: reflector.getAllAndOverride(ROLES_KEY, targets),
        isPublic: reflector.getAllAndOverride(IS_PUBLIC_KEY, targets),
        rateLimits: reflector.getAllAndOverride(RATE_LIMIT_KEY, targets),
        trustedOrigin: reflector.getAllAndOverride(
          REQUIRE_TRUSTED_ORIGIN_KEY,
          targets,
        ),
      });
    }
  }
  return out;
}

describe("route metadata (security invariants)", () => {
  test("every /admin route is restricted to staff roles and never public", () => {
    const admin = routes().filter((r) => r.path.startsWith("/api/v1/admin"));
    expect(admin.length).toBeGreaterThan(40);
    for (const route of admin) {
      expect({
        route: `${route.method} ${route.path}`,
        ok: Boolean(route.roles?.length) && !route.isPublic,
      }).toEqual({ route: `${route.method} ${route.path}`, ok: true });
    }
  });

  test("every mutating route has a rate-limit policy and (outside webhooks/dev) the CSRF gate", () => {
    const exempt = ["/api/v1/webhooks/", "/api/v1/dev/"];
    for (const route of routes().filter((r) => r.method !== "GET")) {
      if (exempt.some((prefix) => route.path.startsWith(prefix))) continue;
      const label = `${route.method} ${route.path}`;
      if (route.path === "/api/v1/chat/threads/:id/messages") {
        // Rate limited inside ChatService.send (shared with the socket path).
        expect(route.trustedOrigin).toBe(true);
        continue;
      }
      if (route.path === "/api/v1/email/unsubscribe") {
        // RFC 8058 one-click: mail providers POST without an Origin; the HMAC token is the authority.
        expect({
          label,
          rateLimited: Boolean(route.rateLimits?.length),
          public: route.isPublic,
        }).toEqual({
          label,
          rateLimited: true,
          public: true,
        });
        continue;
      }
      expect({
        label,
        rateLimited: Boolean(route.rateLimits?.length),
        csrf: Boolean(route.trustedOrigin),
      }).toEqual({ label, rateLimited: true, csrf: true });
    }
  });

  test("every job name has a handler", () => {
    const registry = ctx.app.get(JobRegistry);
    expect(
      (Object.keys(JOBS) as JobName[]).filter((job) => !registry.has(job)),
    ).toEqual([]);
  });
});

describe("platform", () => {
  test("health checks Postgres and both Redis clients", async () => {
    const root = await api(ctx.app, "GET", "/");
    expect(root.status).toBe(200);
    expect(root.body).toMatchObject({
      success: true,
      data: { status: "ok" },
    });
    expect((await api(ctx.app, "GET", "/favicon.ico")).status).toBe(204);
    const health = await api(ctx.app, "GET", "/readyz");
    expect(health.body).toMatchObject({
      status: "healthy",
      checks: { database: true, redisCache: true, redisQueue: true },
    });
    expect((await api(ctx.app, "GET", "/livez")).status).toBe(200);
  });

  test("echoes safe request ids and puts them in error envelopes", async () => {
    const response = await api(ctx.app, "GET", "/api/v1/me", {
      headers: { "x-request-id": "req-12345678" },
    });
    expect(response.status).toBe(401);
    expect(response.headers["x-request-id"]).toBe("req-12345678");
    expect(response.body.error).toMatchObject({
      code: "AUTH_REQUIRED",
      requestId: "req-12345678",
    });
    const unsafe = await api(ctx.app, "GET", "/api/v1/me", {
      headers: { "x-request-id": "<bad>" },
    });
    expect(unsafe.headers["x-request-id"]).not.toBe("<bad>");
  });

  test("serves Prometheus metrics and the OpenAPI document", async () => {
    await api(ctx.app, "GET", "/livez");
    const metrics = await api(ctx.app, "GET", "/metrics");
    expect(metrics.raw).toContain("tc_http_request_duration_seconds");
    const openapi = await api(ctx.app, "GET", "/api/v1/openapi.json");
    expect(openapi.body).toMatchObject({ openapi: "3.1.0" });
    const doc = openapi.body as unknown as {
      paths: Record<
        string,
        Record<
          string,
          { requestBody?: unknown; parameters: { name: string }[] }
        >
      >;
    };
    expect(
      doc.paths["/api/v1/applications"]?.post?.parameters.map((p) => p.name),
    ).toContain("Idempotency-Key");
    expect(
      doc.paths["/api/v1/auth/otp/verify"]?.post?.requestBody,
    ).toBeTruthy();
  });

  test("rate limits by IP with RateLimit headers and Retry-After", async () => {
    const ip = nextIp();
    let last = await api(ctx.app, "POST", "/api/v1/public/contact", {
      ip,
      body: {
        name: "Ravi",
        email: "r@x.in",
        topic: "GENERAL",
        message: "Hello there team",
      },
    });
    expect(last.status).toBe(202);
    expect(Number(last.headers["ratelimit-remaining"])).toBe(4);
    for (let i = 0; i < 5; i += 1) {
      last = await api(ctx.app, "POST", "/api/v1/public/contact", {
        ip,
        body: {
          name: "Ravi",
          email: "r@x.in",
          topic: "GENERAL",
          message: "Hello there team",
        },
      });
    }
    expect(last.status).toBe(429);
    expect(Number(last.headers["retry-after"])).toBeGreaterThan(0);
    await ctx.drain();
    expect(
      ctx.emails.some(
        (e) =>
          e.to === "support@truecasting.in" ||
          e.subject.startsWith("Contact form"),
      ),
    ).toBe(true);
  });

  test("trusts a BFF-signed client IP and ignores a forged one", async () => {
    const send = async (ip: string, secret: string) => {
      const ts = String(Date.now());
      const sig = crypto
        .createHmac("sha256", secret)
        .update(`${ip}|${ts}`)
        .digest("hex");
      return api(ctx.app, "POST", "/api/v1/public/contact", {
        ip: "10.200.0.1",
        headers: { "x-tc-client-ip": ip, "x-tc-ts": ts, "x-tc-sig": sig },
        body: {
          name: "Ravi",
          email: "r@x.in",
          topic: "GENERAL",
          message: "Hello there team",
        },
      });
    };
    const secret = process.env.BFF_SHARED_SECRET as string;
    for (let i = 0; i < 5; i += 1)
      expect((await send("203.0.113.7", secret)).status).toBe(202);
    // A different signed browser IP behind the same proxy has its own budget.
    expect((await send("203.0.113.8", secret)).status).toBe(202);
    // A forged signature falls back to the proxy IP, which still has budget left.
    const forged = await send(
      "203.0.113.7",
      "wrong-secret-wrong-secret-wrong-secret-00",
    );
    expect(forged.status).toBe(202);
  });

  test("app config and catalog are public and cacheable", async () => {
    const config = await api(ctx.app, "GET", "/api/v1/public/app-config");
    expect(config.headers["server-timing"]).toContain("app;dur=");
    expect(config.body.data.featureFlags).toMatchObject({
      phoneLogin: true,
      purchases: true,
    });
    expect(config.body.data.mediaLimits.SHOWREEL.maxDurationSeconds).toBe(300);
    const catalog = await api(ctx.app, "GET", "/api/v1/public/catalog", {
      headers: { "accept-language": "te" },
    });
    expect(catalog.body.data.categories.length).toBeGreaterThan(10);
    const etag = catalog.headers.etag as string;
    const cached = await api(ctx.app, "GET", "/api/v1/public/catalog", {
      headers: { "accept-language": "te", "if-none-match": etag },
    });
    expect(cached.status).toBe(304);
  });

  test("records real-user Web Vitals telemetry with validation", async () => {
    const ok = await api(ctx.app, "POST", "/api/v1/telemetry/web-vitals", {
      body: { name: "LCP", value: 1420, rating: "good", route: "/company" },
    });
    expect(ok.status).toBe(204);
    const bad = await api(ctx.app, "POST", "/api/v1/telemetry/web-vitals", {
      body: { name: "BOGUS", value: -1 },
    });
    expect(bad.status).toBe(422);
  });
});

describe("admin and safety", () => {
  test("Support cannot reach Admin-only routes", async () => {
    const support = await staffSession(ctx.app, "Support");
    for (const [method, path] of [
      ["GET", "/api/v1/admin/team"],
      ["GET", "/api/v1/admin/audit-logs"],
      ["GET", "/api/v1/admin/orders"],
      ["PUT", "/api/v1/admin/pricing-settings"],
      [
        "GET",
        "/api/v1/admin/analytics?metric=signups&from=2026-01-01&to=2026-01-02",
      ],
    ] as const) {
      expect(
        (
          await api(ctx.app, method, path, {
            token: support.token,
            body: method === "PUT" ? { unlock_cost: 2 } : undefined,
          })
        ).status,
      ).toBe(403);
    }
    expect(
      (
        await api(ctx.app, "GET", "/api/v1/admin/dashboard", {
          token: support.token,
        })
      ).status,
    ).toBe(200);
    const member = await signInPhone(ctx.app, "COMPANY");
    expect(
      (
        await api(ctx.app, "GET", "/api/v1/admin/dashboard", {
          token: member.token,
        })
      ).status,
    ).toBe(403);
  });

  test("a report resolved with SUSPEND suspends the member, audits and notifies", async () => {
    const support = await staffSession(ctx.app, "Support");
    const reporter = await signInPhone(ctx.app, "TALENT");
    const offender = await signInPhone(ctx.app, "COMPANY");
    const filed = await api(ctx.app, "POST", "/api/v1/reports", {
      token: reporter.token,
      body: {
        targetType: "MEMBER",
        targetId: offender.memberId,
        reason: "HARASSMENT",
        details: "Rude messages",
      },
    });
    expect(filed.status).toBe(201);
    const dup = await api(ctx.app, "POST", "/api/v1/reports", {
      token: reporter.token,
      body: {
        targetType: "MEMBER",
        targetId: offender.memberId,
        reason: "SPAM",
      },
    });
    expect(dup.body.error?.code).toBe("REPORT_ALREADY_OPEN");
    expect(
      (
        await api(ctx.app, "POST", "/api/v1/reports", {
          token: reporter.token,
          body: {
            targetType: "MEMBER",
            targetId: reporter.memberId,
            reason: "SPAM",
          },
        })
      ).body.error?.code,
    ).toBe("CANNOT_TARGET_SELF");

    const queue = await api(ctx.app, "GET", "/api/v1/admin/reports", {
      token: support.token,
    });
    expect(queue.body.data.items[0]).toMatchObject({
      id: filed.body.data.id,
      priority: 1,
    });
    expect(queue.body.data.counts).toMatchObject({ autoFlag: 0, user: 1 });
    const detail = await api(
      ctx.app,
      "GET",
      `/api/v1/admin/reports/${filed.body.data.id}`,
      { token: support.token },
    );
    expect(detail.status).toBe(200);
    expect(detail.body.data).toMatchObject({
      report: {
        reporterMemberId: reporter.memberId,
        targetMemberId: offender.memberId,
      },
      reporter: { id: reporter.memberId },
      member: { id: offender.memberId },
    });
    const resolved = await api(
      ctx.app,
      "POST",
      `/api/v1/admin/reports/${filed.body.data.id}/resolve`,
      {
        token: support.token,
        body: {
          action: "SUSPEND",
          note: "Harassment confirmed",
          suspendDays: 2,
        },
      },
    );
    expect(resolved.body.data).toMatchObject({
      status: "RESOLVED",
      resolution: "SUSPENDED",
    });
    const member = await prisma.member.findUniqueOrThrow({
      where: { id: offender.memberId },
    });
    expect(member.status).toBe("SUSPENDED");
    expect(member.suspendedUntil).not.toBeNull();
    expect(
      await prisma.auditLog.count({
        where: { entityId: filed.body.data.id, action: "report.resolve" },
      }),
    ).toBe(1);
    await ctx.drain();
    expect(
      await prisma.notification.count({
        where: { memberId: offender.memberId, type: "account.suspended" },
      }),
    ).toBe(1);
    expect(
      await prisma.notification.count({
        where: { memberId: reporter.memberId, type: "report.resolved" },
      }),
    ).toBe(1);

    // Timed suspensions lift on schedule.
    await prisma.member.update({
      where: { id: offender.memberId },
      data: { suspendedUntil: new Date(Date.now() - 1000) },
    });
    await ctx.app.get(JobRegistry).run("suspensions.lift", {});
    expect(
      (
        await prisma.member.findUniqueOrThrow({
          where: { id: offender.memberId },
        })
      ).status,
    ).toBe("ACTIVE");
  });

  test("audit logs are append-only at the database level", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    await api(ctx.app, "PUT", "/api/v1/admin/pricing-settings", {
      token: admin.token,
      body: { signup_free_credits: 7 },
    });
    const row = await prisma.auditLog.findFirstOrThrow({
      where: { action: "pricing.update" },
    });
    await expect(
      prisma.auditLog.update({
        where: { id: row.id },
        data: { reason: "tamper" },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.auditLog.delete({ where: { id: row.id } }),
    ).rejects.toThrow();
    const logs = await api(ctx.app, "GET", "/api/v1/admin/audit-logs", {
      token: admin.token,
      query: { entityType: "pricing_settings" },
    });
    expect(logs.body.data.items.length).toBeGreaterThan(0);
  });

  test("team: invites, role changes and the last-Admin guard", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const invite = await api(ctx.app, "POST", "/api/v1/admin/team/invites", {
      token: admin.token,
      body: { email: `new-${Date.now()}@example.test`, role: "Support" },
    });
    expect(invite.status).toBe(201);
    await ctx.drain();
    expect(ctx.emails.some((e) => e.subject.includes("invited"))).toBe(true);
    expect(
      (
        await api(ctx.app, "PATCH", `/api/v1/admin/team/${admin.memberId}`, {
          token: admin.token,
          body: { role: "Support" },
        })
      ).body.error?.code,
    ).toBe("CANNOT_MODIFY_SELF");
    const support = await staffSession(ctx.app, "Support");
    expect(
      (
        await api(ctx.app, "PATCH", `/api/v1/admin/team/${support.memberId}`, {
          token: admin.token,
          body: { role: "Admin" },
        })
      ).body.data.role,
    ).toBe("Admin");
  });

  test("custom staff roles grant exactly their sections", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const seeded = await api(ctx.app, "GET", "/api/v1/admin/roles", {
      token: admin.token,
    });
    const names = seeded.body.data.items.map((r: { name: string }) => r.name);
    expect(names).toEqual(
      expect.arrayContaining(["Super Admin", "Finance Manager"]),
    );
    const created = await api(ctx.app, "POST", "/api/v1/admin/roles", {
      token: admin.token,
      body: {
        name: `Money ${Date.now()}`,
        sections: ["dashboard", "payments"],
      },
    });
    expect(created.status).toBe(201);
    const roleId = created.body.data.id as string;
    const finance = await staffSession(ctx.app, "Support", roleId);
    const perms = await api(ctx.app, "GET", "/api/v1/admin/me/permissions", {
      token: finance.token,
    });
    expect(perms.body.data.sections).toEqual([
      "dashboard",
      "payments",
      "settings",
    ]);
    expect(
      (
        await api(ctx.app, "GET", "/api/v1/admin/payments", {
          token: finance.token,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await api(ctx.app, "GET", "/api/v1/admin/verifications/companies", {
          token: finance.token,
        })
      ).status,
    ).toBe(403);

    const updated = await api(ctx.app, "PUT", `/api/v1/admin/roles/${roleId}`, {
      token: admin.token,
      body: { sections: ["dashboard", "verifications"] },
    });
    expect(updated.status).toBe(200);
    expect(
      (
        await api(ctx.app, "GET", "/api/v1/admin/payments", {
          token: finance.token,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await api(ctx.app, "GET", "/api/v1/admin/verifications/companies", {
          token: finance.token,
        })
      ).status,
    ).toBe(200);

    expect(
      (
        await api(ctx.app, "DELETE", `/api/v1/admin/roles/${roleId}`, {
          token: admin.token,
        })
      ).body.error?.code,
    ).toBe("ROLE_IN_USE");
    const superRole = seeded.body.data.items.find(
      (r: { isSystem: boolean }) => r.isSystem,
    );
    expect(
      (
        await api(ctx.app, "PUT", `/api/v1/admin/roles/${superRole.id}`, {
          token: admin.token,
          body: { sections: ["dashboard"] },
        })
      ).status,
    ).toBe(403);
  });

  test("staff change their password and are signed out everywhere", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const wrong = await api(ctx.app, "POST", "/api/v1/auth/change-password", {
      token: staff.token,
      body: { currentPassword: "nope", newPassword: "An0ther!Passw0rd#42" },
    });
    expect(wrong.body.error?.code).toBe("INVALID_CURRENT_PASSWORD");
    const ok = await api(ctx.app, "POST", "/api/v1/auth/change-password", {
      token: staff.token,
      body: {
        currentPassword: "Str0ng!Passw0rd#2026",
        newPassword: "An0ther!Passw0rd#42",
      },
    });
    expect(ok.status).toBe(200);
    expect(
      (
        await api(ctx.app, "GET", "/api/v1/admin/me/permissions", {
          token: staff.token,
        })
      ).status,
    ).toBe(401);
  });

  test("catalog edits invalidate the public catalog", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const created = await api(
      ctx.app,
      "POST",
      "/api/v1/admin/catalog/interests",
      {
        token: admin.token,
        body: { code: "PODCASTS", labels: { en: "Podcasts" } },
      },
    );
    expect(created.status).toBe(201);
    const catalog = await api(ctx.app, "GET", "/api/v1/public/catalog");
    expect(
      catalog.body.data.interests.map((i: { code: string }) => i.code),
    ).toContain("PODCASTS");
    await api(ctx.app, "DELETE", "/api/v1/admin/catalog/interests/PODCASTS", {
      token: admin.token,
    });
    expect(
      (
        await api(ctx.app, "GET", "/api/v1/public/catalog")
      ).body.data.interests.map((i: { code: string }) => i.code),
    ).not.toContain("PODCASTS");
  });

  test("admin catalog auto-seeds reference data when tables are empty", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    await prisma.$executeRawUnsafe(
      "TRUNCATE categories, interests, niches, languages, cities, scene_comfort_options, body_types RESTART IDENTITY CASCADE",
    );
    const res = await api(ctx.app, "GET", "/api/v1/admin/catalog/categories", {
      token: admin.token,
    });
    expect(res.status).toBe(200);
    expect(res.body.data.items.length).toBeGreaterThan(10);
  });

  test("maintenance mode blocks members but not staff", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const member = await signInPhone(ctx.app, "TALENT");
    await api(ctx.app, "PUT", "/api/v1/admin/app-config", {
      token: admin.token,
      body: { feature_flags: { maintenance: true } },
    });
    expect(
      (await api(ctx.app, "GET", "/api/v1/me", { token: member.token })).body
        .error?.code,
    ).toBe("MAINTENANCE");
    expect(
      (
        await api(ctx.app, "GET", "/api/v1/admin/dashboard", {
          token: admin.token,
        })
      ).status,
    ).toBe(200);
    await api(ctx.app, "PUT", "/api/v1/admin/app-config", {
      token: admin.token,
      body: { feature_flags: { maintenance: false } },
    });
    expect(
      (await api(ctx.app, "GET", "/api/v1/me", { token: member.token })).status,
    ).toBe(200);
  });

  test("metrics rollup fills daily_metrics and analytics reads it", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    await ctx.app.get(PlatformProcessor).rollup(0);
    const today = new Date(Date.now() + 330 * 60_000)
      .toISOString()
      .slice(0, 10);
    const series = await api(ctx.app, "GET", "/api/v1/admin/analytics", {
      token: admin.token,
      query: { metric: "signups", from: today, to: today },
    });
    expect(series.body.data.series.length).toBeGreaterThan(0);
  });
});

describe("account lifecycle", () => {
  test("deletion needs re-confirmation, can be cancelled, then anonymises after the grace period", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const phone = session.phone as string;
    const noCode = await api(ctx.app, "POST", "/api/v1/me/deletion", {
      token: session.token,
      body: {},
    });
    expect(noCode.body.error?.code).toBe("OTP_INVALID");

    const requestCode = async () => {
      const redis = ctx.app.get(
        (await import("../src/core/redis/redis.service")).RedisService,
      );
      const keys = await redis.cache.keys(`*rl:otpRequestPhone:*${phone}`);
      if (keys.length) await redis.cache.del(...keys);
      await api(ctx.app, "POST", "/api/v1/auth/otp/request", {
        body: { phone },
      });
    };
    await requestCode();
    const requested = await api(ctx.app, "POST", "/api/v1/me/deletion", {
      token: session.token,
      body: { otpCode: "246810" },
    });
    expect(requested.status).toBe(200);
    // Sessions are revoked; signing in again during the grace period is allowed and cancels.
    expect(
      (await api(ctx.app, "GET", "/api/v1/me", { token: session.token }))
        .status,
    ).toBe(401);
    await requestCode();
    const again = await api(ctx.app, "POST", "/api/v1/auth/otp/verify", {
      body: { phone, code: "246810", deviceId: "device-delete1" },
      headers: { "x-client": "mobile" },
    });
    const token = again.body.data.accessToken as string;
    expect(
      (await api(ctx.app, "GET", "/api/v1/me", { token })).body.data.deletion,
    ).not.toBeNull();
    expect(
      (await api(ctx.app, "DELETE", "/api/v1/me/deletion", { token })).status,
    ).toBe(200);
    expect(
      (
        await prisma.member.findUniqueOrThrow({
          where: { id: session.memberId },
        })
      ).status,
    ).toBe("ACTIVE");

    await requestCode();
    await api(ctx.app, "POST", "/api/v1/me/deletion", {
      token,
      body: { otpCode: "246810" },
    });
    await prisma.accountDeletionRequest.update({
      where: { memberId: session.memberId },
      data: { scheduledFor: new Date(Date.now() - 1000) },
    });
    expect(await ctx.app.get(LifecycleProcessor).executeDeletions()).toBe(1);
    const deleted = await prisma.member.findUniqueOrThrow({
      where: { id: session.memberId },
      include: { talentProfile: true },
    });
    expect(deleted).toMatchObject({
      status: "DELETED",
      phoneE164: null,
      email: null,
      firstName: "Deleted user",
    });
    expect(deleted.talentProfile).toMatchObject({
      displayName: "Deleted user",
      visibility: "HIDDEN_BY_USER",
      dob: null,
    });
    expect(await ctx.app.get(LifecycleProcessor).executeDeletions()).toBe(0);
  });

  test("data export builds an archive and emails a link", async () => {
    const session = await signInPhone(ctx.app, "COMPANY");
    await prisma.member.update({
      where: { id: session.memberId },
      data: { email: `export-${Date.now()}@example.test` },
    });
    expect(
      (
        await api(ctx.app, "POST", "/api/v1/me/export", {
          token: session.token,
        })
      ).status,
    ).toBe(202);
    await ctx.drain();
    const file = await prisma.mediaAsset.findFirstOrThrow({
      where: { ownerMemberId: session.memberId, kind: "DATA_EXPORT" },
    });
    const archive = JSON.parse(
      (await ctx.storage.getObject("tc-private", file.objectKey)).toString(
        "utf8",
      ),
    );
    expect(archive.member.id).toBe(session.memberId);
    expect(archive.member).not.toHaveProperty("passwordHash");
    expect(
      await prisma.notification.count({
        where: { memberId: session.memberId, type: "account.export_ready" },
      }),
    ).toBe(1);
  });
});
