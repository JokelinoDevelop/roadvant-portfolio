import { createEnv } from "@t3-oss/env-core";
import { config } from "dotenv";
import { expand } from "dotenv-expand";
import { z } from "zod";

import { SMS_PROVIDERS } from "./auth/sms/select-sms-sender";
import { passwordSchema } from "./common/schemas/password.schema";
import { trustProxySchema } from "./common/schemas/trust-proxy.schema";
import { PINO_LOG_LEVEL_ARRAY } from "./core/logger/logger.constants";
import { assertProductionConfig } from "./production-config";

expand(
  config(
    process.env.DOTENV_CONFIG_PATH
      ? { path: process.env.DOTENV_CONFIG_PATH }
      : undefined
  )
);

const NODE_ENV_ARRAY = ["development", "production", "test"] as const;

/**
 * What a process runs: `api` serves HTTP and enqueues jobs, `worker` runs the
 * queue processors and scheduled jobs, `all` does both (local development and
 * tests). See `core/queue/worker-providers.ts`.
 */
export const PROCESS_ROLES = ["all", "api", "worker"] as const;

export const env = createEnv({
  /**
   * By default, this library will feed the environment variables directly to
   * the Zod validator.
   *
   * This means that if you have an empty string for a value that is supposed
   * to be a number (e.g. `PORT=` in a ".env" file), Zod will incorrectly flag
   * it as a type mismatch violation. Additionally, if you have an empty string
   * for a value that is supposed to be a string with a default value (e.g.
   * `DOMAIN=` in an ".env" file), the default value will never be applied.
   *
   * In order to solve these issues, we recommend that all new projects
   * explicitly specify this option as true.
   */
  emptyStringAsUndefined: true,

  /**
   * What object holds the environment variables at runtime. This is usually
   * `process.env` or `import.meta.env`.
   */
  runtimeEnv: process.env,
  server: {
    ADMIN_EMAIL: z.email(),
    ADMIN_PASSWORD: passwordSchema,
    ALLOWED_ORIGINS: z
      .string()
      .transform((val) => val.split(",").map((v) => v.trim())),
    API_PORT: z.coerce.number(),
    API_URL: z.string().nonempty(),
    BETTER_AUTH_SECRET: z.string().min(1),
    DEV_BIND_HOST: z.union([z.ipv4(), z.ipv6()]).optional(),
    DRIVER_REQUEST_URL_BASE: z
      .string()
      .url()
      .refine((value) => value.endsWith("/"), "Must end with a slash"),
    FACEBOOK_CLIENT_ID: z.string().nonempty(),
    FACEBOOK_CLIENT_SECRET: z.string().nonempty(),
    GEOCODING_BASE_URL: z
      .url()
      .refine((value) => value.endsWith("/"), "Must end with a slash")
      .default("https://nominatim.openstreetmap.org/"),
    GEOCODING_USER_AGENT: z.string().nonempty().default("Roadvant/0.0.1"),
    /** Routing service for stop-to-stop driving distance; off when unset. */
    ROUTING_PROVIDER: z.enum(["osrm", "openrouteservice"]).optional(),
    /** Required for OSRM; OpenRouteService defaults to its public API. */
    ROUTING_BASE_URL: z
      .url()
      .refine((value) => value.endsWith("/"), "Must end with a slash")
      .optional(),
    /** OpenRouteService API key. */
    ROUTING_API_KEY: z.string().nonempty().optional(),
    GOOGLE_CLIENT_ID: z.string().nonempty(),
    GOOGLE_CLIENT_SECRET: z.string().nonempty(),
    /**
     * Microsoft sign-in is on when both are set; the web shows its button
     * through `VITE_MICROSOFT_SIGN_IN_ENABLED`. An Entra app registration.
     */
    MICROSOFT_CLIENT_ID: z.string().nonempty().optional(),
    MICROSOFT_CLIENT_SECRET: z.string().nonempty().optional(),
    LOG_LEVEL: z.enum(PINO_LOG_LEVEL_ARRAY).default("debug"),
    MAIL_FROM: z.string().nonempty(),
    MAIL_HOST: z.string().nonempty(),
    MAIL_PASS: z.string().optional(),
    MAIL_PORT: z.coerce.number(),
    MAIL_USER: z.string().optional(),
    NODE_ENV: z.enum(NODE_ENV_ARRAY).default("development"),
    /** Private S3-compatible bucket for proof-of-delivery files. */
    OBJECT_STORAGE_BUCKET: z.string().nonempty(),
    /**
     * S3 endpoint; unset means AWS S3. Phones and browsers fetch presigned
     * URLs on this host, so it must be reachable from them, not only the API.
     */
    OBJECT_STORAGE_ENDPOINT: z.url().optional(),
    OBJECT_STORAGE_REGION: z.string().nonempty().default("us-east-1"),
    OBJECT_STORAGE_ACCESS_KEY_ID: z.string().nonempty(),
    OBJECT_STORAGE_SECRET_ACCESS_KEY: z.string().nonempty(),
    /** Path-style addressing (`host/bucket/key`), required by MinIO. */
    OBJECT_STORAGE_FORCE_PATH_STYLE: z.stringbool().default(false),
    /** Expo push access token, when the Expo project requires one. */
    EXPO_ACCESS_TOKEN: z.string().nonempty().optional(),
    PROCESS_ROLE: z.enum(PROCESS_ROLES).default("all"),
    /**
     * The outbox relay, in processes that run workers. `off` leaves messages
     * in the outbox; the test suites drive the relay themselves.
     */
    OUTBOX_RELAY: z.enum(["on", "off"]).default("on"),
    POSTGRES_DB: z.string().nonempty(),
    POSTGRES_HOST: z.string().nonempty(),
    POSTGRES_PASSWORD: z.string().nonempty(),
    POSTGRES_PORT: z.coerce.number().positive(),
    /** Connections per process. */
    POSTGRES_POOL_MAX: z.coerce.number().int().positive().default(10),
    /** How long a request waits for a free connection before failing. */
    POSTGRES_CONNECTION_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(5000),
    /** How long an unused connection stays open in the pool. */
    POSTGRES_IDLE_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(30_000),
    /** Server-side limit for one statement; long jobs lift it per transaction. */
    POSTGRES_STATEMENT_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(15_000),
    /** The server ends a session left idle inside an open transaction. */
    POSTGRES_IDLE_IN_TRANSACTION_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(30_000),
    POSTGRES_SEEDING: z.stringbool(),
    /**
     * How long readiness answers 503 after SIGTERM before the app closes, so
     * the load balancer stops routing first. Unset: 5000 in production, 0
     * otherwise.
     */
    SHUTDOWN_GRACE_MS: z.coerce.number().int().nonnegative().optional(),
    /** Sends driver push notifications; off still records them as skipped. */
    PUSH_NOTIFICATIONS_ENABLED: z.stringbool().default(false),
    /** Geocodes stops and customer locations; the name predates locations. */
    STOP_GEOCODING_ENABLED: z.stringbool().default(false),
    SEED_DEMO_PASSWORD: passwordSchema.optional(),
    /** Phone verification codes; defaults to `log` outside production, `off` in it. */
    SMS_PROVIDER: z.enum(SMS_PROVIDERS).optional(),
    POSTGRES_URL: z.string().nonempty(),
    POSTGRES_USER: z.string().nonempty(),
    REDIS_HOST: z.string().nonempty(),
    REDIS_PASSWORD: z.string().nonempty(),
    REDIS_PORT: z.coerce.number().positive(),
    REDIS_URL: z.string().nonempty(),
    /**
     * Which proxies may set `X-Forwarded-For`, so `req.ip` (and the rate
     * limit) sees the visitor. Name every hop in front of the API: the load
     * balancer, the deploy proxy, and the web server, which forwards the
     * visitor's address when it renders pages. Defaults to `loopback` outside
     * production; production must set it.
     */
    TRUST_PROXY: trustProxySchema.optional(),
    WEB_APP_URL: z.string().nonempty(),
  },
});

if (env.NODE_ENV === "production") {
  assertProductionConfig(env);

  if (env.TRUST_PROXY === undefined) {
    throw new Error(
      "TRUST_PROXY is required in production: list the proxies in front of the API"
    );
  }
}

/** Express's `trust proxy` value; see `TRUST_PROXY`. */
export const trustProxy = env.TRUST_PROXY ?? ["loopback"];

if (env.ROUTING_PROVIDER === "osrm" && !env.ROUTING_BASE_URL) {
  throw new Error("ROUTING_BASE_URL is required when ROUTING_PROVIDER is osrm");
}

if (env.ROUTING_PROVIDER === "openrouteservice" && !env.ROUTING_API_KEY) {
  throw new Error(
    "ROUTING_API_KEY is required when ROUTING_PROVIDER is openrouteservice"
  );
}

export type IEnv = typeof env;
