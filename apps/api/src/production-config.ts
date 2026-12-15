import { createHash } from "node:crypto";

import type { IEnv } from "./env";

type ProductionConfig = Pick<
  IEnv,
  | "ADMIN_PASSWORD"
  | "ALLOWED_ORIGINS"
  | "API_URL"
  | "BETTER_AUTH_SECRET"
  | "OBJECT_STORAGE_SECRET_ACCESS_KEY"
  | "POSTGRES_PASSWORD"
  | "POSTGRES_SEEDING"
  | "POSTGRES_URL"
  | "REDIS_PASSWORD"
  | "SEED_DEMO_PASSWORD"
  | "WEB_APP_URL"
>;

// Reject the former public template value even on deployments with an old .env.
const retiredTemplateSha256 =
  "886b2baf023b7af8d172f2fa57081bb878b2fc963ff4608061e3e28652c07658";

function requireSecret(key: string, value: string, minimum: number) {
  if (value.trim().length < minimum || new Set(value).size < 4) {
    throw new Error(
      `${key} requires a generated secret of at least ${minimum} characters in production`
    );
  }
}

function isSecureUrl(value: string) {
  if (!URL.canParse(value)) {
    return false;
  }

  const url = new URL(value);

  return url.protocol === "https:" && !url.username && !url.password;
}

export function assertProductionConfig(config: ProductionConfig) {
  if (config.POSTGRES_SEEDING || config.SEED_DEMO_PASSWORD) {
    throw new Error(
      "Remove demo credentials and disable seeding in production"
    );
  }

  requireSecret("BETTER_AUTH_SECRET", config.BETTER_AUTH_SECRET, 32);

  if (
    createHash("sha256").update(config.BETTER_AUTH_SECRET).digest("hex") ===
    retiredTemplateSha256
  ) {
    throw new Error(
      "Rotate the retired BETTER_AUTH_SECRET before starting production"
    );
  }

  requireSecret("ADMIN_PASSWORD", config.ADMIN_PASSWORD, 16);
  requireSecret("POSTGRES_PASSWORD", config.POSTGRES_PASSWORD, 16);
  requireSecret("REDIS_PASSWORD", config.REDIS_PASSWORD, 16);

  requireSecret(
    "OBJECT_STORAGE_SECRET_ACCESS_KEY",
    config.OBJECT_STORAGE_SECRET_ACCESS_KEY,
    32
  );

  // The pool uses the URL directly. A separately supplied password can differ.
  if (!URL.canParse(config.POSTGRES_URL)) {
    throw new Error("Invalid POSTGRES_URL in production");
  }

  const database = new URL(config.POSTGRES_URL);

  if (
    !["postgres:", "postgresql:"].includes(database.protocol) ||
    !database.hostname ||
    !database.password ||
    database.searchParams.has("password")
  ) {
    throw new Error(
      "In production, POSTGRES_URL must be a PostgreSQL URL with a password in the authority and no password query parameter"
    );
  }

  requireSecret(
    "POSTGRES_URL password",
    decodeURIComponent(database.password),
    16
  );

  if (!isSecureUrl(config.API_URL) || !isSecureUrl(config.WEB_APP_URL)) {
    throw new Error("API_URL and WEB_APP_URL must use HTTPS in production");
  }

  for (const origin of config.ALLOWED_ORIGINS) {
    if (origin === "roadvant://") {
      continue;
    }

    if (
      !isSecureUrl(origin) ||
      origin.includes("*") ||
      new URL(origin).origin !== origin
    ) {
      throw new Error(
        "ALLOWED_ORIGINS requires exact HTTPS origins or roadvant:// in production"
      );
    }
  }
}
