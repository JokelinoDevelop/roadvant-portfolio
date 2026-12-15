import path from "node:path";

import { defineConfig } from "vitest/config";

/**
 * The geofencing load test (`test/load`): not part of any suite. It runs
 * against the database and Redis named in the environment, never a
 * container it starts, so the numbers come from a production-like server.
 */
export default defineConfig({
  resolve: {
    alias: {
      // oxlint-disable-next-line unicorn/prefer-module
      "@": path.resolve(__dirname, "./src"),
    },
    tsconfigPaths: true,
  },
  test: {
    globals: true,
    hookTimeout: 30 * 60_000,
    include: ["test/load/**/*.load-test.ts"],
    root: "./",
    testTimeout: 60 * 60_000,
  },
});
