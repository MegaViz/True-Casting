/**
 * Deterministic environment for the e2e suite, applied before any app module
 * is imported. Jobs run inline (QueueService.drain) and storage is in memory.
 */
const testNumbers = Array.from(
  { length: 400 },
  (_v, i) => `+9190000${String(i).padStart(5, "0")}`,
);

Object.assign(process.env, {
  NODE_ENV: "test",
  DEPLOY_ENV: "test",
  DATABASE_URL: process.env.E2E_DATABASE_URL,
  DB_POOL_MAX: "20",
  REDIS_CACHE_URL: process.env.E2E_REDIS_URL ?? "redis://127.0.0.1:6379/15",
  REDIS_QUEUE_URL: process.env.E2E_REDIS_URL ?? "redis://127.0.0.1:6379/15",
  JOBS_INLINE: "true",
  FEATURE_MEMBER_MFA: "true",
  STORAGE_PROVIDER: "memory",
  // The harness writes to these names; a developer .env must not redirect them.
  B2_BUCKET_PUBLIC: "tc-public",
  B2_BUCKET_PRIVATE: "tc-private",
  MEDIA_PUBLIC_BASE_URL: "https://media.example.test",
  PAYMENTS_PROVIDER: "fake",
  JWT_ACCESS_SECRET: "e2e-access-secret-e2e-access-secret-0123456789",
  ENCRYPTION_KEYS: `v1:${Buffer.alloc(32, 7).toString("base64")}`,
  HMAC_PEPPER: "e2e-pepper-e2e-pepper-e2e-pepper-0123456789",
  PAYMENTS_WEBHOOK_SECRET: "e2e-webhook-secret-e2e-webhook-secret-01234",
  BFF_SHARED_SECRET: "e2e-bff-secret-e2e-bff-secret-e2e-bff-0123456",
  CORS_ALLOWED_ORIGINS: "http://localhost:3000",
  FRONTEND_URL: "http://localhost:3000",
  BACKEND_URL: "http://localhost:5003",
  EMAIL_VERIFICATION_REQUIRED: "false",
  EMAIL_SIGNUP_ENABLED: "true",
  STAFF_MFA_REQUIRED: "true",
  OTP_TEST_NUMBERS: testNumbers.join(","),
  OTP_TEST_CODE: "246810",
  FEATURE_GOOGLE_LOGIN: "true",
  GOOGLE_CLIENT_IDS: "web-client,android-client",
  SOCIAL_PROVIDER: "oauth",
  YOUTUBE_CLIENT_ID: "yt-client",
  YOUTUBE_CLIENT_SECRET: "yt-secret",
  META_APP_ID: "meta-app",
  META_APP_SECRET: "meta-secret",
  LOG_LEVEL: "silent",
});
