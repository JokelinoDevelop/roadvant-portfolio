import { z } from "zod";

const mailEnvSchema = z.object({
  MAIL_FROM: z.string().nonempty(),
  MAIL_HOST: z.string().nonempty(),
  MAIL_PASS: z.string().optional(),
  MAIL_PORT: z.coerce.number().int().positive(),
  MAIL_USER: z.string().optional(),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  // The web app serves the lockup in every email's header.
  WEB_APP_URL: z.string().nonempty(),
});

export type MailEnv = z.infer<typeof mailEnvSchema>;

/**
 * Reads the SMTP settings and the web app's origin, which the API also
 * validates at startup (`apps/api/src/env.ts`, same names). Called when the first mail is sent —
 * after the host process has loaded its `.env` — so importing templates or
 * renderers needs no mail configuration.
 * @throws {z.ZodError} If a required setting is missing or malformed.
 */
export function readMailEnv(): MailEnv {
  return mailEnvSchema.parse(process.env);
}
