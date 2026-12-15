import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

import { PostgreSqlContainer } from "@testcontainers/postgresql";
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { RedisContainer } from "@testcontainers/redis";
import type { StartedRedisContainer } from "@testcontainers/redis";
import { GenericContainer } from "testcontainers";
import type { TestProject } from "vitest/node";

import {
  TEST_ENV_DEFAULTS,
  TEST_ENVIRONMENT_KEY,
} from "./helpers/test-environment";
import type { TestEnvironment } from "./helpers/test-environment";

// Built from the same Dockerfile as the local database (PostgreSQL + PostGIS).
const POSTGRES_IMAGE = "roadvant-postgres:18.7-postgis-3.7";

const POSTGRES_DOCKERFILE_DIRECTORY = fileURLToPath(
  new URL("../../../docker/postgres/", import.meta.url)
);

const POSTGRES_DATABASE = "roadvant_test";
const POSTGRES_USER = "roadvant_test";
const POSTGRES_PASSWORD = "roadvant_test";
const REDIS_IMAGE = "redis:8.6.2";
const REDIS_PASSWORD = "roadvant-e2e-redis";
const API_ROOT = fileURLToPath(new URL("../", import.meta.url));

function normalizePostgresConnectionUri(connectionUri: string) {
  return connectionUri.replace(/^postgres:/u, "postgresql:");
}

function buildEnvironment(
  postgres: StartedPostgreSqlContainer,
  redis: StartedRedisContainer
): TestEnvironment {
  return {
    ...TEST_ENV_DEFAULTS,
    POSTGRES_DB: postgres.getDatabase(),
    POSTGRES_HOST: postgres.getHost(),
    POSTGRES_PASSWORD: postgres.getPassword(),
    POSTGRES_PORT: String(postgres.getPort()),
    POSTGRES_URL: normalizePostgresConnectionUri(postgres.getConnectionUri()),
    POSTGRES_USER: postgres.getUsername(),
    REDIS_HOST: redis.getHost(),
    REDIS_PASSWORD: redis.getPassword(),
    REDIS_PORT: String(redis.getPort()),
    REDIS_URL: redis.getConnectionUrl(),
  };
}

async function buildPostgresImage(): Promise<void> {
  // Docker's layer cache makes repeated builds near-instant; the image is kept
  // so later runs reuse it.
  await GenericContainer.fromDockerfile(POSTGRES_DOCKERFILE_DIRECTORY).build(
    POSTGRES_IMAGE,
    { deleteOnExit: false }
  );
}

async function runSchemaPush(environment: TestEnvironment): Promise<void> {
  const child = spawn("pnpm", ["exec", "drizzle-kit", "push", "--force"], {
    cwd: API_ROOT,
    env: { ...process.env, ...environment },
    stdio: "inherit",
  });

  let spawnError: Error | undefined;

  child.once("error", (error) => {
    spawnError = error;
  });

  const [code, signal] = await once(child, "close");

  if (spawnError) {
    throw new Error("Failed to start drizzle-kit push", { cause: spawnError });
  }

  if (code === 0) {
    return;
  }

  throw new Error(
    `drizzle-kit push failed with code ${String(code)} and signal ${String(signal)}`
  );
}

type StartedContainer = StartedPostgreSqlContainer | StartedRedisContainer;

async function stopAfterFailedStart(start: Promise<StartedContainer>) {
  try {
    const container = await start;
    await container.stop();
  } catch {
    // Preserve the startup or schema error as the primary failure.
  }
}

function collectRejectedReasons(
  results: PromiseSettledResult<unknown>[]
): unknown[] {
  return results.flatMap((result) =>
    result.status === "rejected" ? [result.reason] : []
  );
}

export default async function globalSetup(project: TestProject) {
  // The suite owns cleanup explicitly. Disabling Ryuk keeps the same setup
  // working with rootless Podman, where the Testcontainers 12.1 reaper cannot
  // reliably connect to its log-wait strategy. An explicit caller setting is
  // preserved for runtimes where Ryuk is available and desired.
  process.env.TESTCONTAINERS_RYUK_DISABLED ??= "true";

  await buildPostgresImage();

  const postgresContainer = new PostgreSqlContainer(POSTGRES_IMAGE)
    .withDatabase(POSTGRES_DATABASE)
    .withUsername(POSTGRES_USER)
    .withPassword(POSTGRES_PASSWORD);

  const redisContainer = new RedisContainer(REDIS_IMAGE).withPassword(
    REDIS_PASSWORD
  );

  let postgresStart: Promise<StartedPostgreSqlContainer> | undefined;
  let redisStart: Promise<StartedRedisContainer> | undefined;

  try {
    postgresStart = postgresContainer.start();
    redisStart = redisContainer.start();
    const [postgres, redis] = await Promise.all([postgresStart, redisStart]);
    const environment = buildEnvironment(postgres, redis);

    await runSchemaPush(environment);
    project.provide(TEST_ENVIRONMENT_KEY, environment);

    return async () => {
      const results = await Promise.allSettled([postgres.stop(), redis.stop()]);
      const errors = collectRejectedReasons(results);

      if (errors.length > 0) {
        throw new AggregateError(errors, "Failed to stop test containers");
      }
    };
  } catch (error) {
    const cleanup = [
      ...(postgresStart ? [stopAfterFailedStart(postgresStart)] : []),
      ...(redisStart ? [stopAfterFailedStart(redisStart)] : []),
    ];

    await Promise.all(cleanup);

    throw error;
  }
}
