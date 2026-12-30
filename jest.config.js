/** @type {import('jest').Config} */
const tsJest = (jsx) => [
  "ts-jest",
  {
    tsconfig: {
      ignoreDeprecations: "6.0",
      rootDir: ".",
      module: "commonjs",
      moduleResolution: "node10",
      target: "ES2020",
      jsx,
      esModuleInterop: true,
      strict: true,
      skipLibCheck: true,
    },
  },
];

const moduleNameMapper = {
  "^@/(.*)$": "<rootDir>/src/$1",
  "^@truecasting/validation$": "<rootDir>/packages/validation/src/index.ts",
  "^@truecasting/shared/(.*)$": "<rootDir>/packages/shared/src/$1",
};

module.exports = {
  projects: [
    {
      displayName: "unit",
      testEnvironment: "node",
      roots: ["<rootDir>/src", "<rootDir>/packages"],
      testMatch: ["**/*.test.ts"],
      moduleNameMapper,
      transform: { "^.+\\.tsx?$": tsJest("react-jsx") },
    },
    {
      // Component tests: React Testing Library in jsdom, beside the component as *.test.tsx.
      displayName: "dom",
      testEnvironment: "jsdom",
      roots: ["<rootDir>/src"],
      testMatch: ["**/*.test.tsx"],
      setupFilesAfterEnv: ["<rootDir>/jest.setup.dom.ts"],
      moduleNameMapper: {
        ...moduleNameMapper,
        "\\.css$": "<rootDir>/test/style-stub.js",
        // Per-icon entry points are ESM-only; the package's CJS bundle exports the same components.
        "^@animateicons/react/(lucide|huge)/.+$": "@animateicons/react/$1",
      },
      transform: { "^.+\\.tsx?$": tsJest("react-jsx") },
    },
  ],
};
