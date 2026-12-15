import { randomBytes } from "node:crypto";

import { describe, expect, it } from "vitest";

import { assertProductionConfig } from "./production-config";

const secret = randomBytes(32).toString("hex");

const config = {
  ADMIN_PASSWORD: randomBytes(12).toString("base64url"),
  ALLOWED_ORIGINS: ["https://app.example.test", "roadvant://"],
  API_URL: "https://api.example.test",
  BETTER_AUTH_SECRET: secret,
  OBJECT_STORAGE_SECRET_ACCESS_KEY: secret,
  POSTGRES_PASSWORD: secret,
  POSTGRES_SEEDING: false,
  POSTGRES_URL: `postgres://app:${secret}@db/roadvant`,
  REDIS_PASSWORD: secret,
  SEED_DEMO_PASSWORD: undefined,
  WEB_APP_URL: "https://app.example.test",
};

describe(assertProductionConfig, () => {
  it.each([
    { ADMIN_PASSWORD: "Example1!" },
    { BETTER_AUTH_SECRET: "x".repeat(32) },
    { POSTGRES_PASSWORD: "short" },
    { REDIS_PASSWORD: "short" },
    { OBJECT_STORAGE_SECRET_ACCESS_KEY: "short" },
    { POSTGRES_URL: "postgres://app:weak@db/roadvant" },
    { POSTGRES_URL: "postgres://app@db/roadvant" },
    { POSTGRES_URL: `${config.POSTGRES_URL}?password=weak` },
    { POSTGRES_URL: `https://app:${secret}@db/roadvant` },
    { POSTGRES_SEEDING: true },
    { SEED_DEMO_PASSWORD: secret },
    { API_URL: "http://api.example.test" },
    { WEB_APP_URL: "http://app.example.test" },
    { ALLOWED_ORIGINS: ["https://*.example.test"] },
    { ALLOWED_ORIGINS: [...config.ALLOWED_ORIGINS, "exp://"] },
  ])("rejects unsafe production overrides %#", (override) => {
    expect(() => assertProductionConfig({ ...config, ...override })).toThrow(
      /production/iu
    );
  });
});
