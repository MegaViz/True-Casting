/**
 * Production boot must fail on unsafe configuration (fresh child processes,
 * because env.validation runs at import time).
 */
import { spawnSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(__dirname, "..", "..");

const SAFE_PRODUCTION = {
  RESEND_API_KEY: "re_test",
  NODE_ENV: "production",
  DEPLOY_ENV: "production",
  DATABASE_URL: "postgresql://u:p@db:5432/tc",
  REDIS_CACHE_URL: "redis://cache:6379/0",
  REDIS_QUEUE_URL: "redis://queue:6379/0",
  FRONTEND_URL: "https://truecasting.in",
  BACKEND_URL: "https://api.truecasting.in",
  CORS_ALLOWED_ORIGINS: "https://truecasting.in",
  JWT_ACCESS_SECRET: "0f6d2c8e9b4a7135f0e2d9c8b7a6f5e4d3c2b1a0f9e8d7c6",
  ENCRYPTION_KEYS: `v1:${Buffer.alloc(32, 3).toString("base64")}`,
  HMAC_PEPPER: "a1b2c3d4e5f60718293a4b5c6d7e8f9011223344556677889900",
  PAYMENTS_WEBHOOK_SECRET: "c0ffee00c0ffee00c0ffee00c0ffee00c0ffee00c0ffee",
  BFF_SHARED_SECRET:
    "b3f5a7c9d1e2f40516273849a0b1c2d3e4f5061728394a5b6c7d8e9f0a1b2c3d4e5f60718",
  METRICS_TOKEN:
    "d4e5f60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f0a1b2c3",
  EMAIL_VERIFICATION_REQUIRED: "false",
  FEATURE_PHONE_LOGIN: "false",
  STORAGE_PROVIDER: "b2",
  B2_KEY_ID: "key",
  B2_APPLICATION_KEY: "app-key",
  B2_ENDPOINT: "https://s3.eu-central-003.backblazeb2.com",
  B2_REGION: "eu-central-003",
  B2_BUCKET_PUBLIC: "tc-public",
  B2_BUCKET_PRIVATE: "tc-private",
  MEDIA_PUBLIC_BASE_URL: "https://media.truecasting.in",
};

function boot(
  overrides: Record<string, string | undefined>,
  script = "require('./src/config/env.validation')",
) {
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? "",
    SystemRoot: process.env.SystemRoot ?? "",
    // Set but empty: dotenv never overwrites them from a local .env.production.
    OTP_TEST_NUMBERS: "",
    OTP_TEST_CODE: "",
  };
  for (const [key, value] of Object.entries({
    ...SAFE_PRODUCTION,
    ...overrides,
  }))
    env[key] = value ?? "";
  return spawnSync(
    process.execPath,
    ["-r", "ts-node/register/transpile-only", "-e", script],
    {
      cwd: root,
      env,
      encoding: "utf8",
      timeout: 60_000,
    },
  );
}

test("JWT issuer and audience default to the project slug", () => {
  const res = boot(
    { JWT_ISSUER: undefined, JWT_AUDIENCE: undefined },
    `const { envConfig } = require('./src/config/env.validation');
     const { project } = require('./src/config/project');
     const assert = require('node:assert/strict');
     assert.equal(envConfig.JWT_ISSUER, project.slug + '-api');
     assert.equal(envConfig.JWT_AUDIENCE, project.slug + '-app');`,
  );
  expect(res.stderr).toBe("");
  expect(res.status).toBe(0);
});

describe("production configuration safety", () => {
  test("a safe production configuration boots", () => {
    expect(boot({}).status).toBe(0);
  });

  test("staging falls back to REDIS_URL when REDIS_CACHE_URL and REDIS_QUEUE_URL are unset", () => {
    const res = boot(
      {
        DEPLOY_ENV: "staging",
        REDIS_CACHE_URL: undefined,
        REDIS_QUEUE_URL: undefined,
        REDIS_URL: "redis://default:pw@redis-svc:6379/0",
      },
      "const { envConfig } = require('./src/config/env.validation'); console.log(JSON.stringify({ c: envConfig.REDIS_CACHE_URL, q: envConfig.REDIS_QUEUE_URL }));",
    );
    expect(res.status).toBe(0);
    expect(JSON.parse(res.stdout.trim())).toEqual({
      c: "redis://default:pw@redis-svc:6379/0",
      q: "redis://default:pw@redis-svc:6379/0",
    });
  });

  test("staging shares REDIS_CACHE_URL for queue when REDIS_QUEUE_URL and REDIS_URL are unset", () => {
    const res = boot(
      {
        DEPLOY_ENV: "staging",
        REDIS_CACHE_URL: "redis://default:pw@redis-svc:6379/0",
        REDIS_QUEUE_URL: undefined,
        REDIS_URL: undefined,
      },
      "const { envConfig } = require('./src/config/env.validation'); console.log(JSON.stringify({ c: envConfig.REDIS_CACHE_URL, q: envConfig.REDIS_QUEUE_URL }));",
    );
    expect(res.status).toBe(0);
    expect(res.stderr).toMatch(
      /REDIS_QUEUE_URL is not set; sharing REDIS_CACHE_URL/,
    );
    expect(JSON.parse(res.stdout.trim())).toEqual({
      c: "redis://default:pw@redis-svc:6379/0",
      q: "redis://default:pw@redis-svc:6379/0",
    });
  });

  test("non-production with remote REDIS_CACHE_URL shares it for queue even if NODE_ENV=development", () => {
    const res = boot(
      {
        NODE_ENV: "development",
        DEPLOY_ENV: undefined,
        RUN_WORKER_IN_API: "true",
        REDIS_CACHE_URL: "redis://default:pw@redis-svc:6379/0",
        REDIS_QUEUE_URL: undefined,
        REDIS_URL: undefined,
      },
      "const { envConfig } = require('./src/config/env.validation'); console.log(JSON.stringify({ c: envConfig.REDIS_CACHE_URL, q: envConfig.REDIS_QUEUE_URL }));",
    );
    expect(res.status).toBe(0);
    expect(res.stderr).toMatch(
      /REDIS_QUEUE_URL is not set; sharing REDIS_CACHE_URL/,
    );
    expect(JSON.parse(res.stdout.trim())).toEqual({
      c: "redis://default:pw@redis-svc:6379/0",
      q: "redis://default:pw@redis-svc:6379/0",
    });
  });

  test("staging refuses to boot when no Redis URL is configured", () => {
    const res = boot({
      DEPLOY_ENV: "staging",
      REDIS_CACHE_URL: undefined,
      REDIS_QUEUE_URL: undefined,
      REDIS_URL: undefined,
    });
    expect(res.status).not.toBe(0);
    expect(res.stderr).toMatch(/'REDIS_CACHE_URL' \(or 'REDIS_URL'\)/);
  });

  test.each([
    ["fake payments", { PAYMENTS_PROVIDER: "fake" }, /PAYMENTS_PROVIDER=fake/],
    [
      "Razorpay test key",
      {
        PAYMENTS_PROVIDER: "razorpay",
        RAZORPAY_KEY_ID: "rzp_test_local",
        RAZORPAY_KEY_SECRET: "test-only",
        RAZORPAY_WEBHOOK_SECRET: "test-only",
      },
      /RAZORPAY_KEY_ID must start with rzp_live_/,
    ],
    [
      "a missing BFF secret",
      { BFF_SHARED_SECRET: undefined },
      /BFF_SHARED_SECRET is required/,
    ],
    ["a missing metrics token", { METRICS_TOKEN: undefined }, /METRICS_TOKEN/],
    [
      "console OTP with phone login on",
      { FEATURE_PHONE_LOGIN: "true" },
      /OTP_PROVIDER=console/,
    ],
    [
      "OTP test numbers",
      { OTP_TEST_NUMBERS: "+919000000001", OTP_TEST_CODE: "123456" },
      /OTP_TEST_NUMBERS/,
    ],
    [
      "memory storage",
      { STORAGE_PROVIDER: "memory" },
      /STORAGE_PROVIDER must be b2/,
    ],
    [
      "missing encryption keys",
      { ENCRYPTION_KEYS: undefined },
      /ENCRYPTION_KEYS is required/,
    ],
    ["missing Redis", { REDIS_QUEUE_URL: undefined }, /REDIS_QUEUE_URL/],
    [
      "missing B2 bucket",
      { B2_BUCKET_PRIVATE: undefined },
      /B2_BUCKET_PRIVATE is required/,
    ],
    [
      "placeholder secret",
      {
        JWT_ACCESS_SECRET:
          "replace-with-a-random-secret-of-at-least-32-characters",
      },
      /placeholder/,
    ],
    [
      "http CORS origin",
      { CORS_ALLOWED_ORIGINS: "http://truecasting.in" },
      /https/,
    ],
  ])("refuses %s", (_name, overrides, message) => {
    const result = boot(overrides);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(message);
  });
});

describe("embedded worker defaults", () => {
  const BASE = {
    DATABASE_URL: SAFE_PRODUCTION.DATABASE_URL,
    JWT_ACCESS_SECRET: SAFE_PRODUCTION.JWT_ACCESS_SECRET,
    CORS_ALLOWED_ORIGINS: "http://localhost:3000",
  };
  const env = { ...SAFE_PRODUCTION, OTP_TEST_NUMBERS: "", OTP_TEST_CODE: "" };

  function flags(overrides: Record<string, string>) {
    const res = spawnSync(
      process.execPath,
      [
        "-r",
        "ts-node/register/transpile-only",
        "-e",
        "const { envConfig: e } = require('./src/config/env.validation'); console.log(JSON.stringify({ run: e.RUN_WORKER_IN_API, role: e.PROCESS_ROLE, http: e.WORKER_HTTP_ENABLED, pool: e.DB_POOL_MAX, envRole: process.env.PROCESS_ROLE }));",
      ],
      {
        cwd: root,
        env: {
          PATH: process.env.PATH ?? "",
          SystemRoot: process.env.SystemRoot ?? "",
          // Set but empty: dotenv never fills them from a local .env file.
          RUN_WORKER_IN_API: "",
          PROCESS_ROLE: "",
          WORKER_HTTP_ENABLED: "",
          DB_POOL_MAX: "",
          ...overrides,
        },
        encoding: "utf8",
        timeout: 60_000,
      },
    );
    if (res.status !== 0) throw new Error(res.stderr);
    return JSON.parse(res.stdout.trim().split("\n").pop() as string);
  }

  test("production runs the worker in the api with a larger pool", () => {
    expect(flags(env)).toEqual({
      run: true,
      role: "api+worker",
      http: false,
      pool: 22,
      envRole: "api+worker",
    });
  });

  test.each(["development", "test"])("%s keeps it off", (NODE_ENV) => {
    expect(flags({ ...BASE, NODE_ENV })).toEqual({
      run: false,
      role: "api",
      http: false,
      pool: 12,
      envRole: "api",
    });
  });

  test("an explicit flag wins over the default", () => {
    expect(
      flags({ ...BASE, NODE_ENV: "development", RUN_WORKER_IN_API: "true" }),
    ).toMatchObject({ run: true, role: "api+worker" });
    expect(flags({ ...env, RUN_WORKER_IN_API: "false" })).toMatchObject({
      run: false,
      role: "api",
      pool: 12,
    });
  });

  test("the standalone worker never embeds and keeps its own http server", () => {
    expect(flags({ ...env, PROCESS_ROLE: "worker" })).toEqual({
      run: false,
      role: "worker",
      http: true,
      pool: 12,
      envRole: "worker",
    });
  });
});
