import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [viteReact()],
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    // Let jsdom own localStorage even when Node exposes a storage global.
    execArgv: ["--no-experimental-webstorage"],
    setupFiles: ["./src/test/setup.ts"],
    // The multi-step form workflows take 3–4 s each in jsdom on their own;
    // with every file running in parallel they passed the 5 s default and
    // failed at random. A hung test still fails, just later.
    testTimeout: 15_000,
  },
});
