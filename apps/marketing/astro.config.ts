import tailwindcss from "@tailwindcss/vite";
import { defineConfig, envField } from "astro/config";

export default defineConfig({
  env: {
    schema: {
      // Where "Start free" and "Sign in" lead: the web app's origin.
      PUBLIC_APP_URL: envField.string({
        access: "public",
        context: "client",
        default: "http://localhost:5173",
      }),
    },
  },
  server: { port: 4321 },
  vite: { plugins: [tailwindcss()] },
});
