import path from "node:path";

import { defineConfig } from "vitest/config";

const CONTAINER_STARTUP_TIMEOUT_MS = 180_000;

export default defineConfig({
  resolve: {
    alias: {
      // oxlint-disable-next-line unicorn/prefer-module
      "@": path.resolve(__dirname, "./src"),
    },
    tsconfigPaths: true,
  },
  test: {
    // Integration files share one database and reset its rows between cases.
    fileParallelism: false,
    globalSetup: ["./test/global-setup.ts"],
    globals: true,
    hookTimeout: CONTAINER_STARTUP_TIMEOUT_MS,
    include: ["test/integration/**/*.integration-test.ts"],
    root: "./",
    setupFiles: ["./test/setup-env.ts"],
    testTimeout: 30_000,
  },
});
