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
    // Containers are shared and the suite signs in and mutates rows — running
    // files in parallel against one database would have them racing.
    fileParallelism: false,
    globalSetup: ["./test/global-setup.ts"],
    globals: true,
    hookTimeout: CONTAINER_STARTUP_TIMEOUT_MS,
    include: ["**/*.e2e-test.ts"],
    root: "./",
    setupFiles: ["./test/setup-env.ts"],
    testTimeout: 30_000,
  },
});
