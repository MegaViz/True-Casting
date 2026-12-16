/**
 * Two projects:
 *  - unit: pure functions and policies (no network), src/** /*.test.ts
 *  - e2e:  the real Nest + Fastify stack against Postgres 16 and Redis
 *          (embedded Postgres locally, E2E_DATABASE_URL / E2E_REDIS_URL in CI)
 * @type {import('jest').Config}
 */
const tsJest = ["ts-jest", { tsconfig: "tsconfig.json" }];

module.exports = {
  testTimeout: 60_000,
  collectCoverageFrom: [
    "src/common/**/*.ts",
    "src/core/session/**/*.ts",
    "!**/*.test.ts",
  ],
  coverageThreshold: {
    "./src/common/": { branches: 38, lines: 55 },
    "./src/core/session/": { branches: 58, lines: 62 },
  },
  projects: [
    {
      displayName: "unit",
      preset: "ts-jest",
      testEnvironment: "node",
      roots: ["<rootDir>/src"],
      testMatch: ["**/*.test.ts"],
      setupFiles: ["<rootDir>/src/test/setup-env.ts"],
      transform: { "^.+\\.tsx?$": tsJest },
      clearMocks: true,
    },
    {
      displayName: "e2e",
      preset: "ts-jest",
      testEnvironment: "node",
      roots: ["<rootDir>/test"],
      testMatch: ["**/*.e2e.test.ts"],
      globalSetup: "<rootDir>/test/global-setup.ts",
      globalTeardown: "<rootDir>/test/global-teardown.ts",
      setupFiles: ["<rootDir>/test/setup-env.ts"],
      transform: { "^.+\\.tsx?$": tsJest },
    },
  ],
};
