/**
 * Loads .env (side effect on import), validates the environment, and exports
 * the typed `envConfig`. Production misconfiguration throws at boot, including
 * unsafe integration adapters (console OTP, fake payments, memory storage).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { project } from "./project";

const isProduction = process.env.NODE_ENV === "production";

// Managed platforms inject variables directly; a local file is only a fallback.
for (const envPath of [
  path.resolve(
    __dirname,
    "..",
    "..",
    isProduction ? ".env.production" : ".env",
  ),
  path.resolve(process.cwd(), isProduction ? ".env.production" : ".env"),
]) {
  if (fs.existsSync(envPath)) {
    config({ path: envPath, quiet: true });
    break;
  }
}

const PLACEHOLDER = /replace[_-]?with|placeholder|change[_-]?me|your[_-]?/i;

/** Where this process runs. Unsafe adapters are refused only in `production`. */
type DeployEnv = "development" | "test" | "staging" | "production";

function deployEnv(): DeployEnv {
  const raw = process.env.DEPLOY_ENV?.trim().toLowerCase();
  if (raw) {
    if (!["development", "test", "staging", "production"].includes(raw)) {
      throw new Error(
        "DEPLOY_ENV must be development, test, staging or production",
      );
    }
    return raw as DeployEnv;
  }
  if (process.env.NODE_ENV === "test") return "test";
  return isProduction ? "production" : "development";
}

const DEPLOY_ENV = deployEnv();
const isLiveProduction = DEPLOY_ENV === "production";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Environment variable '${name}' is not defined`);
  return value;
}

function optional(name: string): string | undefined {
  return process.env[name]?.trim() || undefined;
}

function integer(name: string, fallback: number, min = 0): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min) {
    throw new Error(
      `Environment variable '${name}' must be an integer >= ${min}`,
    );
  }
  return parsed;
}

function bool(name: string, fallback: boolean): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (!raw) return fallback;
  return ["true", "1", "yes", "on"].includes(raw);
}

function checkSecret(name: string, value: string): string {
  if (value.length < 32) {
    throw new Error(
      `${name} must be at least 32 characters. Generate one with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`,
    );
  }
  if (isProduction && PLACEHOLDER.test(value)) {
    throw new Error(`${name} must be a real random secret, not a placeholder`);
  }
  return value;
}

function secret(name: string): string {
  return checkSecret(name, required(name));
}

function optionalSecret(name: string): string | undefined {
  const value = optional(name);
  return value ? checkSecret(name, value) : undefined;
}

function oneOf<T extends string>(
  name: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const raw = (process.env[name]?.trim() || fallback) as T;
  if (!allowed.includes(raw)) {
    throw new Error(`${name} must be one of: ${allowed.join(", ")}`);
  }
  return raw;
}

function url(name: string): string | undefined {
  const raw = isProduction ? required(name) : optional(name);
  if (!raw) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`Environment variable '${name}' is not a valid URL`);
  }
  if (isProduction && parsed.protocol !== "https:") {
    throw new Error(
      `Environment variable '${name}' must use https in production`,
    );
  }
  return raw.replace(/\/+$/, "");
}

function duration(name: string, fallbackSeconds: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallbackSeconds;
  const match = raw.match(/^(\d+)([smhd])$/i);
  if (!match) {
    throw new Error(
      `Environment variable '${name}' must look like 15m, 8h or 7d`,
    );
  }
  const unit = { s: 1, m: 60, h: 3600, d: 86400 }[match[2]!.toLowerCase()]!;
  return Number.parseInt(match[1]!, 10) * unit;
}

function validateCors(): string {
  const raw = process.env.CORS_ALLOWED_ORIGINS?.trim() ?? "";
  if (isProduction) {
    required("CORS_ALLOWED_ORIGINS");
    const insecure = raw
      .split(",")
      .map((origin) => origin.trim())
      .filter((origin) => origin && !origin.startsWith("https://"));
    if (insecure.length > 0) {
      throw new Error(
        `CORS_ALLOWED_ORIGINS must be https:// origins in production: ${insecure.join(", ")}`,
      );
    }
  } else if (!raw) {
    // biome-ignore lint/suspicious/noConsole: boot-time diagnostics run before the logger is available
    console.warn(
      "[security] CORS_ALLOWED_ORIGINS is not set; all cross-origin requests will be blocked.",
    );
  }
  return raw;
}

/**
 * Outside production a missing key is derived from JWT_ACCESS_SECRET so local
 * development works without extra setup; production must configure it.
 */
function devOnlyKey(purpose: string): string {
  return crypto
    .createHmac("sha256", required("JWT_ACCESS_SECRET"))
    .update(`dev-only:${purpose}`)
    .digest("base64");
}

function derivedSecret(name: string, purpose: string): string {
  const value = optional(name);
  if (value) return checkSecret(name, value);
  if (isProduction) {
    throw new Error(`Environment variable '${name}' is required in production`);
  }
  return devOnlyKey(purpose);
}

function encryptionKeys(): string {
  const value = optional("ENCRYPTION_KEYS");
  if (value) return value;
  if (isProduction) {
    throw new Error("ENCRYPTION_KEYS is required in production");
  }
  return `v1:${devOnlyKey("field-encryption")}`;
}

if (isProduction && process.env.EXPOSE_STACK_TRACES === "true") {
  throw new Error("EXPOSE_STACK_TRACES cannot be enabled in production");
}

/**
 * Background jobs run inside the api process by default in production (one
 * deployment). Off elsewhere: laptops share a remote dev DB where purge and
 * retention jobs must never run (guardrails.md); tests use JOBS_INLINE.
 */
const RUN_WORKER_IN_API =
  process.env.PROCESS_ROLE !== "worker" &&
  bool("RUN_WORKER_IN_API", isProduction);
/** api | worker | api+worker; names DB/Redis connections and log lines. */
const PROCESS_ROLE =
  optional("PROCESS_ROLE") ?? (RUN_WORKER_IN_API ? "api+worker" : "api");
// Read directly by the logger, which loads without envConfig.
process.env.PROCESS_ROLE = PROCESS_ROLE;

function isLocalRedisUrl(value: string): boolean {
  try {
    const { hostname } = new URL(value);
    return (
      hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1"
    );
  } catch {
    return false;
  }
}

function resolveStagingRedis(
  primaryName: "REDIS_CACHE_URL" | "REDIS_QUEUE_URL",
  fallbackName: "REDIS_CACHE_URL" | "REDIS_QUEUE_URL",
  localFallback: string,
): string {
  const direct = optional(primaryName) || optional("REDIS_URL");
  if (direct) return direct;
  const peer = optional(fallbackName);
  if (peer && (isProduction || RUN_WORKER_IN_API || !isLocalRedisUrl(peer))) {
    // biome-ignore lint/suspicious/noConsole: boot-time diagnostics run before the logger is available
    console.warn(
      `[redis] ${primaryName} is not set; sharing ${fallbackName} in ${DEPLOY_ENV}. Set a dedicated ${primaryName} before enabling production traffic.`,
    );
    return peer;
  }
  if (isProduction) {
    throw new Error(
      `Environment variable '${primaryName}' (or 'REDIS_URL') is required when NODE_ENV=production`,
    );
  }
  return localFallback;
}

const OTP_PROVIDERS = ["console"] as const;
const PAYMENTS_PROVIDERS = ["disabled", "fake", "razorpay"] as const;
const STORAGE_PROVIDERS = ["b2", "memory"] as const;

export const envConfig = {
  NODE_ENV: process.env.NODE_ENV || "production",
  // These checks historically require an explicit production runtime.
  IS_NODE_PRODUCTION: process.env.NODE_ENV === "production",
  EXPOSE_STACK_TRACES: process.env.EXPOSE_STACK_TRACES === "true",
  API_VERSION: process.env.API_VERSION ?? "v1",
  DEPLOY_ENV,
  PORT: integer("PORT", 5003, 1),
  PROCESS_ROLE,
  RUN_WORKER_IN_API,
  WORKER_PORT: integer("WORKER_PORT", 5010, 1),
  /** Worker's own /health and /metrics on WORKER_PORT; the api serves both when embedded. */
  WORKER_HTTP_ENABLED: bool("WORKER_HTTP_ENABLED", PROCESS_ROLE === "worker"),
  LOG_LEVEL: process.env.LOG_LEVEL || "info",

  DATABASE_URL: required("DATABASE_URL"),
  DIRECT_URL: optional("DIRECT_URL"),
  // Embedded job concurrency (~30 slots) shares the api pool.
  DB_POOL_MAX: integer("DB_POOL_MAX", RUN_WORKER_IN_API ? 22 : 12, 1),
  DB_STATEMENT_TIMEOUT_MS: integer("DB_STATEMENT_TIMEOUT_MS", 15_000, 0),

  REDIS_CACHE_URL: isLiveProduction
    ? required("REDIS_CACHE_URL")
    : resolveStagingRedis(
        "REDIS_CACHE_URL",
        "REDIS_QUEUE_URL",
        "redis://127.0.0.1:6379/0",
      ),
  REDIS_QUEUE_URL: isLiveProduction
    ? required("REDIS_QUEUE_URL")
    : resolveStagingRedis(
        "REDIS_QUEUE_URL",
        "REDIS_CACHE_URL",
        "redis://127.0.0.1:6379/1",
      ),

  FRONTEND_URL: url("FRONTEND_URL"),
  BACKEND_URL: url("BACKEND_URL"),
  CORS_ALLOWED_ORIGINS: validateCors(),
  /** Comma-separated reverse-proxy CIDRs trusted for X-Forwarded-For. */
  TRUST_PROXY_CIDRS: optional("TRUST_PROXY_CIDRS"),
  /** Shared with the web BFF; signs X-TC-Client-IP (Phase 2). */
  BFF_SHARED_SECRET: optionalSecret("BFF_SHARED_SECRET"),

  // Access tokens: signed JWTs, kept in client memory only.
  JWT_ACCESS_SECRET: secret("JWT_ACCESS_SECRET"),
  JWT_ISSUER: process.env.JWT_ISSUER || `${project.slug}-api`,
  JWT_AUDIENCE: process.env.JWT_AUDIENCE || `${project.slug}-app`,
  /** Verify-only key during rotation (G20). */
  JWT_ACCESS_SECRET_PREVIOUS: optionalSecret("JWT_ACCESS_SECRET_PREVIOUS"),
  ACCESS_TOKEN_TTL_SECONDS: duration("JWT_ACCESS_EXPIRES_IN", 15 * 60),
  STAFF_ACCESS_TOKEN_TTL_SECONDS: duration("STAFF_ACCESS_EXPIRES_IN", 10 * 60),
  // Refresh tokens: opaque, hashed at rest; HttpOnly cookie (web) or body (mobile).
  REFRESH_TOKEN_TTL_SECONDS: duration("REFRESH_TOKEN_EXPIRES_IN", 7 * 86400),
  MOBILE_REFRESH_TTL_SECONDS: duration("MOBILE_REFRESH_TTL", 60 * 86400),
  STAFF_REFRESH_TTL_SECONDS: duration("STAFF_REFRESH_TTL", 12 * 3600),
  STAFF_IDLE_TIMEOUT_SECONDS: duration("STAFF_IDLE_TIMEOUT", 30 * 60),

  MAX_SIGNIN_ATTEMPTS: integer("MAX_SIGNIN_ATTEMPTS", 5, 1),

  /** Public email + password sign-up (G4). Staff use invites instead. */
  EMAIL_SIGNUP_ENABLED: bool("EMAIL_SIGNUP_ENABLED", !isProduction),
  // When true, sign-in is refused until the member verifies their email.
  EMAIL_VERIFICATION_REQUIRED: bool("EMAIL_VERIFICATION_REQUIRED", true),
  /** Staff without MFA may only reach the enrolment endpoints. */
  STAFF_MFA_REQUIRED: bool("STAFF_MFA_REQUIRED", isLiveProduction),
  COMPANY_NAME: process.env.COMPANY_NAME || "",
  RESEND_API_KEY: optional("RESEND_API_KEY"),
  /** Origin of the admin panel, used in staff emails (invites, resets). Falls back to FRONTEND_URL. */
  ADMIN_URL: optional("ADMIN_URL"),
  EMAIL_FROM_ADDRESS: optional("EMAIL_FROM_ADDRESS"),
  SUPPORT_EMAIL: optional("SUPPORT_EMAIL") || project.supportEmail,

  ENCRYPTION_KEYS: encryptionKeys(),
  HMAC_PEPPER: derivedSecret("HMAC_PEPPER", "hmac-pepper"),

  // Integration adapters (docs/plans/PHASE_1_BACKEND.md §1.3).
  OTP_PROVIDER: oneOf("OTP_PROVIDER", OTP_PROVIDERS, "console"),
  OTP_TEST_NUMBERS: (optional("OTP_TEST_NUMBERS") ?? "")
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean),
  OTP_TEST_CODE: optional("OTP_TEST_CODE"),
  PUSH_PROVIDER: oneOf("PUSH_PROVIDER", ["noop", "fcm"] as const, "noop"),
  FCM_PROJECT_ID: optional("FCM_PROJECT_ID"),
  FCM_CLIENT_EMAIL: optional("FCM_CLIENT_EMAIL"),
  FCM_PRIVATE_KEY: optional("FCM_PRIVATE_KEY"),
  APNS_KEY_ID: optional("APNS_KEY_ID"),
  APNS_TEAM_ID: optional("APNS_TEAM_ID"),
  APNS_PRIVATE_KEY: optional("APNS_PRIVATE_KEY"),
  APNS_BUNDLE_ID: optional("APNS_BUNDLE_ID"),
  APNS_PRODUCTION: bool("APNS_PRODUCTION", isLiveProduction),
  WHATSAPP_PROVIDER: oneOf(
    "WHATSAPP_PROVIDER",
    ["noop", "cloud"] as const,
    "noop",
  ),
  WHATSAPP_PHONE_NUMBER_ID: optional("WHATSAPP_PHONE_NUMBER_ID"),
  WHATSAPP_ACCESS_TOKEN: optional("WHATSAPP_ACCESS_TOKEN"),
  PAYMENTS_PROVIDER: oneOf(
    "PAYMENTS_PROVIDER",
    PAYMENTS_PROVIDERS,
    isLiveProduction ? "disabled" : "fake",
  ),
  PAYMENTS_WEBHOOK_SECRET: derivedSecret(
    "PAYMENTS_WEBHOOK_SECRET",
    "payments-webhook",
  ),
  RAZORPAY_KEY_ID: optional("RAZORPAY_KEY_ID"),
  RAZORPAY_KEY_SECRET: optional("RAZORPAY_KEY_SECRET"),
  RAZORPAY_WEBHOOK_SECRET: optional("RAZORPAY_WEBHOOK_SECRET"),
  KYC_PROVIDER: oneOf("KYC_PROVIDER", ["manual"] as const, "manual"),
  SOCIAL_PROVIDER: oneOf(
    "SOCIAL_PROVIDER",
    ["manual", "oauth"] as const,
    "manual",
  ),
  YOUTUBE_CLIENT_ID: optional("YOUTUBE_CLIENT_ID"),
  YOUTUBE_CLIENT_SECRET: optional("YOUTUBE_CLIENT_SECRET"),
  META_APP_ID: optional("META_APP_ID"),
  META_APP_SECRET: optional("META_APP_SECRET"),
  META_GRAPH_VERSION: optional("META_GRAPH_VERSION") ?? "v23.0",
  /** OAuth client ids whose ID tokens are accepted: web first, then Android, iOS. */
  GOOGLE_CLIENT_IDS: (optional("GOOGLE_CLIENT_IDS") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean),
  CAPTCHA_PROVIDER: oneOf("CAPTCHA_PROVIDER", ["noop"] as const, "noop"),
  STORAGE_PROVIDER: oneOf(
    "STORAGE_PROVIDER",
    STORAGE_PROVIDERS,
    isLiveProduction ? "b2" : "memory",
  ),

  B2_KEY_ID: optional("B2_KEY_ID"),
  B2_APPLICATION_KEY: optional("B2_APPLICATION_KEY"),
  B2_ENDPOINT: optional("B2_ENDPOINT"),
  B2_REGION: optional("B2_REGION"),
  B2_BUCKET_PUBLIC: optional("B2_BUCKET_PUBLIC"),
  B2_BUCKET_PRIVATE: optional("B2_BUCKET_PRIVATE"),
  MEDIA_PUBLIC_BASE_URL: optional("MEDIA_PUBLIC_BASE_URL")?.replace(/\/+$/, ""),

  SELLER_GSTIN: optional("SELLER_GSTIN"),
  SELLER_LEGAL_NAME: optional("SELLER_LEGAL_NAME") || project.legalName,
  SELLER_ADDRESS: optional("SELLER_ADDRESS") || "",
  SELLER_STATE_CODE: optional("SELLER_STATE_CODE") || "36",

  /** Bearer token for /metrics; required in production (the route should also be blocked at the edge). */
  METRICS_TOKEN: isLiveProduction
    ? secret("METRICS_TOKEN")
    : optionalSecret("METRICS_TOKEN"),

  // Feature-flag defaults; app_config.feature_flags overrides them at runtime.
  FEATURE_PHONE_LOGIN: bool("FEATURE_PHONE_LOGIN", !isLiveProduction),
  FEATURE_GOOGLE_LOGIN: bool("FEATURE_GOOGLE_LOGIN", false),
  FEATURE_FEATURED_LISTINGS: bool("FEATURE_FEATURED_LISTINGS", true),
  FEATURE_EMAIL_NOTIFICATIONS: bool("FEATURE_EMAIL_NOTIFICATIONS", true),
  /** Member two-factor enrolment; off until the app version that understands challenges is forced (D7). */
  FEATURE_MEMBER_MFA: bool("FEATURE_MEMBER_MFA", false),
  /** Delivery/read receipts in chat (Q-S1). */
  FEATURE_CHAT_RECEIPTS: bool("FEATURE_CHAT_RECEIPTS", true),
  /** "Online" between company and talent while both have the thread open (Q-S2). */
  FEATURE_CHAT_PRESENCE: bool("FEATURE_CHAT_PRESENCE", true),
  /** End-to-end encrypted chat (docs/adr/0008-chat-e2ee.md); off until legal review and the min app version. */
  FEATURE_E2EE_CHAT: bool("FEATURE_E2EE_CHAT", false),
  MAINTENANCE_MODE: bool("MAINTENANCE_MODE", false),
} as const;

function assertProductionSafety(): void {
  if (!isLiveProduction) return;
  const problems: string[] = [];
  if (envConfig.OTP_PROVIDER === "console" && envConfig.FEATURE_PHONE_LOGIN) {
    problems.push(
      "OTP_PROVIDER=console cannot deliver codes in production; set FEATURE_PHONE_LOGIN=false until an SMS adapter exists",
    );
  }
  if (envConfig.OTP_TEST_NUMBERS.length > 0 || envConfig.OTP_TEST_CODE) {
    problems.push("OTP_TEST_NUMBERS / OTP_TEST_CODE are refused in production");
  }
  if (
    envConfig.FEATURE_GOOGLE_LOGIN &&
    envConfig.GOOGLE_CLIENT_IDS.length === 0
  ) {
    problems.push("FEATURE_GOOGLE_LOGIN needs GOOGLE_CLIENT_IDS");
  }
  if (!envConfig.BFF_SHARED_SECRET) {
    problems.push(
      "BFF_SHARED_SECRET is required: without it every web user shares the proxy's IP in rate limits",
    );
  }
  if (envConfig.PAYMENTS_PROVIDER === "fake") {
    problems.push("PAYMENTS_PROVIDER=fake is refused in production");
  }
  if (envConfig.STORAGE_PROVIDER !== "b2") {
    problems.push("STORAGE_PROVIDER must be b2 in production");
  }
  for (const name of [
    "B2_KEY_ID",
    "B2_APPLICATION_KEY",
    "B2_ENDPOINT",
    "B2_REGION",
    "B2_BUCKET_PUBLIC",
    "B2_BUCKET_PRIVATE",
    "MEDIA_PUBLIC_BASE_URL",
  ] as const) {
    if (!envConfig[name]) problems.push(`${name} is required in production`);
  }
  if (problems.length > 0) {
    throw new Error(
      `Unsafe production configuration:\n- ${problems.join("\n- ")}`,
    );
  }
}

assertProductionSafety();

if (
  isLiveProduction &&
  envConfig.PAYMENTS_PROVIDER === "razorpay" &&
  !envConfig.RAZORPAY_KEY_ID?.startsWith("rzp_live_")
)
  throw new Error("RAZORPAY_KEY_ID must start with rzp_live_ in production");

function requireProviderVariables(
  provider: string,
  names: readonly (keyof typeof envConfig)[],
) {
  const missing = names.filter((name) => !envConfig[name]);
  if (missing.length)
    throw new Error(`${provider} requires ${missing.join(", ")}`);
}
if (envConfig.PAYMENTS_PROVIDER === "razorpay")
  requireProviderVariables("PAYMENTS_PROVIDER=razorpay", [
    "RAZORPAY_KEY_ID",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
  ]);
if (envConfig.PUSH_PROVIDER === "fcm")
  requireProviderVariables("PUSH_PROVIDER=fcm", [
    "FCM_PROJECT_ID",
    "FCM_CLIENT_EMAIL",
    "FCM_PRIVATE_KEY",
  ]);
if (envConfig.WHATSAPP_PROVIDER === "cloud") {
  requireProviderVariables("WHATSAPP_PROVIDER=cloud", [
    "WHATSAPP_PHONE_NUMBER_ID",
    "WHATSAPP_ACCESS_TOKEN",
  ]);
  if (
    !/^\d+$/.test(envConfig.WHATSAPP_PHONE_NUMBER_ID ?? "") ||
    !/^v\d+\.\d+$/.test(envConfig.META_GRAPH_VERSION)
  )
    throw new Error("Invalid WhatsApp phone number id or Meta Graph version");
}

if (envConfig.ADMIN_URL) {
  let adminUrl: URL | undefined;
  try {
    adminUrl = new URL(envConfig.ADMIN_URL);
  } catch {
    // reported below
  }
  if (!adminUrl || (isProduction && adminUrl.protocol !== "https:"))
    throw new Error("ADMIN_URL must be a valid URL (https in production)");
}

if (isLiveProduction && !envConfig.RESEND_API_KEY) {
  throw new Error(
    "RESEND_API_KEY is required in live production: email sign-in codes and password resets cannot work without it",
  );
}

if (
  isProduction &&
  envConfig.EMAIL_VERIFICATION_REQUIRED &&
  !envConfig.RESEND_API_KEY
) {
  throw new Error(
    "RESEND_API_KEY is required when EMAIL_VERIFICATION_REQUIRED=true (set EMAIL_VERIFICATION_REQUIRED=false to skip email verification)",
  );
}
