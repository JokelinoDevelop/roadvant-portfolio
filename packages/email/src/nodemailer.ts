import { createTransport } from "nodemailer";
import type { Transporter } from "nodemailer";

import { readMailEnv } from "./env";

let mailTransporter: Transporter | undefined;

/**
 * Nodemailer's defaults (2 minutes to connect, 10 minutes of socket
 * inactivity) let one unreachable SMTP server hold a request or queue job for
 * minutes. These fail fast enough for the queue's retry to take over.
 */
const SMTP_TIMEOUTS = {
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 30_000,
};

function createMailTransporter(): Transporter {
  const mailEnv = readMailEnv();
  const isProduction = mailEnv.NODE_ENV === "production";

  return createTransport(
    {
      host: mailEnv.MAIL_HOST,
      port: mailEnv.MAIL_PORT,
      secure: false,
      ...SMTP_TIMEOUTS,
      ...(isProduction && {
        auth: { pass: mailEnv.MAIL_PASS, user: mailEnv.MAIL_USER },
      }),
    },
    { from: mailEnv.MAIL_FROM }
  );
}

/**
 * The process-wide SMTP transport, created on first use from the validated
 * mail settings. Every message defaults to `MAIL_FROM` as its sender.
 */
export function getMailTransporter(): Transporter {
  mailTransporter ??= createMailTransporter();

  return mailTransporter;
}
