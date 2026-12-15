import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Sending reads validated SMTP settings and the web app origin; tests stub
    // the transport itself.
    env: {
      MAIL_FROM: "Roadvant <noreply@example.test>",
      MAIL_HOST: "localhost",
      MAIL_PORT: "1025",
      WEB_APP_URL: "https://app.example.test",
    },
  },
});
