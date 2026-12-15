// oxlint-disable typescript/consistent-type-definitions
import type { IEnv } from "@/env";

export const TEST_ENVIRONMENT_KEY = "testEnvironment" as const;

export const TEST_ADMIN_EMAIL = "admin@test.roadvant.test";

export const TEST_ADMIN_PASSWORD = "Roadvant-test-123!";

type SerializedEnv = {
  [Key in keyof IEnv]: string;
};

export type TestEnvironment = SerializedEnv & {
  NODE_ENV: "test";
  POSTGRES_SEEDING: "false";
};

declare module "vitest" {
  export interface ProvidedContext {
    testEnvironment: TestEnvironment;
  }
}

export const TEST_ENV_DEFAULTS = {
  ADMIN_EMAIL: TEST_ADMIN_EMAIL,
  ADMIN_PASSWORD: TEST_ADMIN_PASSWORD,
  ALLOWED_ORIGINS: "http://localhost:5173",
  API_PORT: "3000",
  API_URL: "http://localhost:3000",
  BETTER_AUTH_SECRET: "roadvant-e2e-secret-at-least-32-characters",
  DRIVER_REQUEST_URL_BASE: "https://example.test/driver/requests/",
  FACEBOOK_CLIENT_ID: "e2e-facebook-client",
  FACEBOOK_CLIENT_SECRET: "e2e-facebook-secret",
  GEOCODING_BASE_URL: "https://geocoding.invalid/",
  GEOCODING_USER_AGENT: "Roadvant-e2e",
  GOOGLE_CLIENT_ID: "e2e-google-client",
  GOOGLE_CLIENT_SECRET: "e2e-google-secret",
  LOG_LEVEL: "silent",
  MAIL_FROM: "Roadvant E2E <noreply@e2e.roadvant.test>",
  MAIL_HOST: "127.0.0.1",
  MAIL_PASS: "",
  MAIL_PORT: "1025",
  MAIL_USER: "",
  NODE_ENV: "test",
  // Tests replace ObjectStorage with an in-memory fake; nothing connects here.
  OBJECT_STORAGE_ACCESS_KEY_ID: "e2e-object-storage",
  OBJECT_STORAGE_BUCKET: "roadvant-e2e",
  OBJECT_STORAGE_FORCE_PATH_STYLE: "true",
  OBJECT_STORAGE_REGION: "us-east-1",
  OBJECT_STORAGE_SECRET_ACCESS_KEY: "e2e-object-storage-secret",
  PROCESS_ROLE: "all",
  // The suites drive the relay themselves (test/helpers/outbox.ts).
  OUTBOX_RELAY: "off",
  POSTGRES_POOL_MAX: "10",
  POSTGRES_CONNECTION_TIMEOUT_MS: "5000",
  POSTGRES_IDLE_TIMEOUT_MS: "30000",
  // Low enough that the timeout test can exceed it quickly; far above any
  // statement the suites run.
  POSTGRES_STATEMENT_TIMEOUT_MS: "3000",
  POSTGRES_IDLE_IN_TRANSACTION_TIMEOUT_MS: "30000",
  POSTGRES_SEEDING: "false",
  SEED_DEMO_PASSWORD: "",
  PUSH_NOTIFICATIONS_ENABLED: "false",
  SHUTDOWN_GRACE_MS: "0",
  STOP_GEOCODING_ENABLED: "false",
  WEB_APP_URL: "http://localhost:5173",
} as const satisfies Partial<TestEnvironment>;
