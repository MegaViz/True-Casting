/**
 * E2E harness: boots the production HTTP stack (createHttpApp) with the api
 * modules plus every job processor, resets Postgres/Redis per file, runs
 * queued jobs inline, captures outbound email, and signs members in through
 * the real OTP / password / MFA endpoints.
 */
import crypto from "node:crypto";
import { Module } from "@nestjs/common";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import type { AccountType } from "@prisma/client";
import type { LightMyRequestResponse } from "fastify";
import { generateSync } from "otplib";
import { AppModule } from "../src/app.module";
import { createHttpApp } from "../src/bootstrap/http-app";
import { pgPool, prisma } from "../src/config/db.config";
import { OutboxRelay } from "../src/core/events/outbox.relay";
import { QueueService } from "../src/core/queue/queue.service";
import { RedisService } from "../src/core/redis/redis.service";
import { STORAGE_ADAPTER } from "../src/core/storage/storage.interface";
import type { MemoryStorage } from "../src/integrations/storage-memory";
import { setEmailTransportForTests } from "../src/modules/email/email.service";
import { ProcessorsModule } from "../src/processors.module";
import { seedReferenceData } from "../src/scripts/reference-data";
import type { OutboundEmail } from "../src/shared/lib/email-transport";
import { hashPassword } from "../src/shared/utils/password.util";

@Module({ imports: [AppModule, ProcessorsModule] })
class E2eRootModule {}

export interface TestContext {
  app: NestFastifyApplication;
  emails: OutboundEmail[];
  storage: MemoryStorage;
  drain(): Promise<void>;
  close(): Promise<void>;
}

const TABLES = [
  '"Member"',
  "outbox_events",
  "error_events",
  "idempotency_keys",
  "reports",
  "blocks",
  "moderation_actions",
  "audit_logs",
  "auth_events",
  "orders",
  "payments",
  "payment_webhook_events",
  "invoices",
  "invoice_sequences",
  "credit_notes",
  "chat_threads",
  "banners",
  "offensive_terms",
  "daily_metrics",
  "admin_invites",
  "audition_videos",
  "app_config",
  "credit_packs",
  "plans",
  "subscriptions",
  "rate_benchmarks",
  "pricing_settings",
];

let ctx: TestContext | undefined;
let phoneCounter = 0;
let ipCounter = 1;

export async function createTestContext(): Promise<TestContext> {
  await prisma.$executeRawUnsafe(
    `TRUNCATE ${TABLES.join(", ")} RESTART IDENTITY CASCADE`,
  );
  await seedReferenceData(prisma, "support@example.test");

  const emails: OutboundEmail[] = [];
  setEmailTransportForTests({
    provider: "test",
    send: async (message) => {
      emails.push(message);
      return { ok: true, providerId: crypto.randomUUID() };
    },
  });

  const app = await createHttpApp(E2eRootModule, { silent: true });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  await app.get(RedisService).cache.flushdb();
  const queues = app.get(QueueService);
  queues.resetInline();
  const relay = app.get(OutboxRelay);

  const drain = async () => {
    for (let round = 0; round < 50; round += 1) {
      const published = await relay.drainOnce();
      const ran = await queues.drain();
      if (published === 0 && ran === 0) return;
    }
    throw new Error("Jobs did not settle after 50 rounds");
  };

  ctx = {
    app,
    emails,
    storage: app.get(STORAGE_ADAPTER) as MemoryStorage,
    drain,
    close: async () => {
      setEmailTransportForTests(null);
      await app.close();
      await prisma.$disconnect();
      await pgPool.end().catch(() => undefined);
    },
  };
  return ctx;
}

/** A second api instance on the same database and Redis (multi-process tests). */
export async function createExtraApp(): Promise<NestFastifyApplication> {
  const app = await createHttpApp(E2eRootModule, { silent: true });
  await app.init();
  return app;
}

/** A unique client IP per call so per-IP limits never couple unrelated tests. */
export const nextIp = () =>
  `10.${Math.floor(ipCounter / 65_000) % 250}.${Math.floor(ipCounter / 250) % 250}.${(ipCounter++ % 250) + 1}`;
export const nextPhone = () =>
  `+9190000${String(phoneCounter++ % 400).padStart(5, "0")}`;

export interface ApiOptions {
  token?: string;
  body?: unknown;
  headers?: Record<string, string>;
  ip?: string;
  query?: Record<string, string>;
}

export async function api(
  app: NestFastifyApplication,
  method: string,
  url: string,
  options: ApiOptions = {},
) {
  const response: LightMyRequestResponse = await app.inject({
    method: method as "GET",
    url,
    remoteAddress: options.ip ?? nextIp(),
    query: options.query,
    headers: {
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      ...(options.body !== undefined
        ? { "content-type": "application/json" }
        : {}),
      ...options.headers,
    },
    ...(options.body !== undefined
      ? { payload: JSON.stringify(options.body) }
      : {}),
  });
  let json: {
    success?: boolean;
    data?: any;
    error?: {
      code: string;
      message: string;
      details?: Record<string, unknown>;
    };
  } = {};
  try {
    json = response.body ? JSON.parse(response.body) : {};
  } catch {
    // Non-JSON responses (metrics, HTML) are read from response.body.
  }
  return {
    status: response.statusCode,
    body: json,
    headers: response.headers,
    raw: response.body,
  };
}

export interface Session {
  token: string;
  refreshToken?: string;
  memberId: string;
  phone?: string;
}

export const CONSENTS = { termsVersion: "1", privacyVersion: "1" };

/** Phone OTP sign-up / sign-in through the real endpoints (test numbers). */
export async function signInPhone(
  app: NestFastifyApplication,
  accountType: AccountType,
  phone = nextPhone(),
  mobile = true,
): Promise<Session> {
  const headers = mobile ? { "x-client": "mobile" } : undefined;
  const requested = await api(app, "POST", "/api/v1/auth/otp/request", {
    body: { phone, accountType },
    headers,
  });
  if (requested.status !== 200)
    throw new Error(`otp request failed: ${JSON.stringify(requested.body)}`);
  const verified = await api(app, "POST", "/api/v1/auth/otp/verify", {
    body: {
      phone,
      code: "246810",
      accountType,
      deviceId: `device-${phone.slice(-6)}`,
      consents: CONSENTS,
    },
    headers,
  });
  if (verified.status !== 200)
    throw new Error(`otp verify failed: ${JSON.stringify(verified.body)}`);
  return {
    token: verified.body.data.accessToken,
    refreshToken: verified.body.data.refreshToken,
    memberId: verified.body.data.user.id,
    phone,
  };
}

/** Re-issues an access token (after state changes such as verification). */
export async function refreshMobile(
  app: NestFastifyApplication,
  session: Session,
): Promise<Session> {
  const response = await api(app, "POST", "/api/v1/auth/refresh", {
    body: { refreshToken: session.refreshToken },
    headers: { "x-client": "mobile" },
  });
  if (response.status !== 200)
    throw new Error(`refresh failed: ${JSON.stringify(response.body)}`);
  return {
    ...session,
    token: response.body.data.accessToken,
    refreshToken: response.body.data.refreshToken,
  };
}

export const STAFF_PASSWORD = "Str0ng!Passw0rd#2026";

/** Creates a staff member with TOTP enrolled and signs in through password + MFA. */
export async function staffSession(
  app: NestFastifyApplication,
  role: "Admin" | "Support" = "Admin",
  staffRoleId?: string,
): Promise<Session & { secret: string; code: string }> {
  const suffix = crypto.randomBytes(4).toString("hex");
  const email = `${role.toLowerCase()}-${suffix}@example.test`;
  const { encryptField } = await import("../src/core/crypto/field-encryption");
  const { generateSecret } = await import("otplib");
  const secret = generateSecret();
  const member = await prisma.member.create({
    data: {
      email,
      username: `${role.toLowerCase()}${suffix}`,
      firstName: role,
      passwordHash: await hashPassword(STAFF_PASSWORD),
      role,
      staffRoleId: staffRoleId ?? null,
      onboardingStep: "DONE",
      emailVerifiedAt: new Date(),
      mfaTotpSecretEnc: encryptField(secret),
      mfaEnabledAt: new Date(),
    },
  });
  const ip = nextIp();
  const signIn = await api(app, "POST", "/api/v1/auth/sign-in", {
    body: { identifier: email, password: STAFF_PASSWORD },
    ip,
  });
  if (signIn.status !== 200 || !signIn.body.data.mfaRequired)
    throw new Error(`staff sign-in failed: ${JSON.stringify(signIn.body)}`);
  const code = generateSync({ secret });
  const verify = await api(app, "POST", "/api/v1/auth/mfa/verify", {
    body: { mfaToken: signIn.body.data.mfaToken, code },
    ip,
  });
  if (verify.status !== 200)
    throw new Error(`mfa verify failed: ${JSON.stringify(verify.body)}`);
  return {
    token: verify.body.data.accessToken,
    memberId: member.id,
    secret,
    code,
  };
}

/** Uploads bytes through the real presign → PUT (memory) → complete flow. */
export async function uploadMedia(
  context: TestContext,
  session: Session,
  input: { kind: string; mime: string; body: Buffer },
): Promise<string> {
  const created = await api(context.app, "POST", "/api/v1/media/uploads", {
    token: session.token,
    body: { kind: input.kind, mime: input.mime, sizeBytes: input.body.length },
  });
  if (created.status !== 201)
    throw new Error(`upload init failed: ${JSON.stringify(created.body)}`);
  const { mediaId, upload } = created.body.data;
  const media = await prisma.mediaAsset.findUniqueOrThrow({
    where: { id: mediaId },
  });
  let parts: { partNumber: number; etag: string }[] | undefined;
  if (upload.method === "PUT") {
    await context.storage.putObject(
      "tc-" + (media.bucket === "PUBLIC_MEDIA" ? "public" : "private"),
      media.objectKey,
      input.body,
      input.mime,
    );
  } else {
    parts = upload.parts.map((part: { partNumber: number }) => {
      const start = (part.partNumber - 1) * upload.partSize;
      return {
        partNumber: part.partNumber,
        etag: context.storage.putPart(
          upload.uploadId,
          part.partNumber,
          input.body.subarray(start, start + upload.partSize),
        ),
      };
    });
  }
  const completed = await api(
    context.app,
    "POST",
    `/api/v1/media/uploads/${mediaId}/complete`,
    { token: session.token, body: parts ? { parts } : {} },
  );
  if (completed.status !== 200)
    throw new Error(
      `upload complete failed: ${JSON.stringify(completed.body)}`,
    );
  await context.drain();
  return mediaId;
}

/** Clears the 30-second OTP resend cooldown for a phone (tests reuse numbers). */
export async function clearOtpCooldown(
  app: NestFastifyApplication,
  phone: string,
): Promise<void> {
  const redis = app.get(RedisService);
  const keys = await redis.cache.keys(`*rl:otpRequestPhone:*${phone}`);
  if (keys.length > 0) await redis.cache.del(...keys);
}

/** The session cookie (not the legacy-path clearing cookie) from Set-Cookie. */
export function sessionCookie(
  setCookie: string | string[] | undefined,
  name: "refresh_token" | "staff_refresh_token" = "refresh_token",
): string {
  const all = Array.isArray(setCookie)
    ? setCookie
    : setCookie
      ? [setCookie]
      : [];
  const pattern = new RegExp(`^${name}=[^;]+`);
  const live = all.find((c) => pattern.test(c) && /Path=\/api(;|$)/i.test(c));
  return live ? (live.split(";")[0] as string) : "";
}

/**
 * A real MP4 (ffmpeg test pattern) when ffmpeg is installed; otherwise a stub
 * with a valid ftyp box, which the worker accepts unprobed outside production.
 */
export function testVideo(seconds = 2): Buffer {
  const { execFileSync } =
    require("node:child_process") as typeof import("node:child_process");
  const os = require("node:os") as typeof import("node:os");
  const path = require("node:path") as typeof import("node:path");
  const fs = require("node:fs") as typeof import("node:fs");
  const file = path.join(os.tmpdir(), `tc-test-${crypto.randomUUID()}.mp4`);
  try {
    execFileSync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        `testsrc=size=160x120:rate=2:duration=${seconds}`,
        "-pix_fmt",
        "yuv420p",
        "-y",
        file,
      ],
      { timeout: 60_000 },
    );
    return fs.readFileSync(file);
  } catch {
    return Buffer.concat([
      Buffer.from([0, 0, 0, 0x18]),
      Buffer.from("ftypmp42"),
      Buffer.alloc(2048, 1),
    ]);
  } finally {
    fs.rmSync(file, { force: true });
  }
}

export const hasFfmpeg = (): boolean => {
  try {
    (
      require("node:child_process") as typeof import("node:child_process")
    ).execFileSync("ffprobe", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

export const idem = () => ({ "idempotency-key": crypto.randomUUID() });

export async function closeContext(): Promise<void> {
  await ctx?.close();
  ctx = undefined;
}

export { prisma };
