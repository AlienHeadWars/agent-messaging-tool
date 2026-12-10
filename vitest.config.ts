import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Tests run against each package's source, so nothing needs building first.
    alias: [
      {
        find: /^@agent-messaging-tool\/core$/,
        replacement: fileURLToPath(new URL("./packages/core/src/index.ts", import.meta.url)),
      },
      {
        find: /^@agent-messaging-tool\/git-store$/,
        replacement: fileURLToPath(new URL("./packages/git-store/src/index.ts", import.meta.url)),
      },
    ],
  },
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.ts", "test/**/*.test.ts"],
    // The store's tests run real git, and starting a git process on Windows is slow: a test
    // that races three pushes takes over the default 5 seconds there. CI's 10 minutes is the
    // real budget.
    testTimeout: 30_000,
    coverage: {
      provider: "v8",
      include: ["packages/*/src/**/*.ts", "apps/*/src/**/*.ts"],
      reporter: ["text", "json-summary"],
      thresholds: {
        lines: 100,
        functions: 100,
        statements: 100,
        branches: 100,
      },
    },
  },
});
