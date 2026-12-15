import { TransactionalAdapterDrizzleOrm } from "@nestjs-cls/transactional-adapter-drizzle-orm";
import { Inject, Provider } from "@nestjs/common";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { env } from "@/env";

import { relations } from "./schemas/relations";

/**
 * Opens a Postgres pool and its Drizzle client. The app gets one through
 * `DatabaseProvider` (inject it with `@InjectDb()`); command-line scripts use
 * `cliDatabase`. Whoever creates one closes it (`$client.end()`).
 *
 * The pool's limits are explicit so a slow query or a leaked transaction
 * fails instead of holding a connection forever. Jobs whose statements are
 * long by design lift the statement timeout for their own transaction
 * (`withStatementTimeout`).
 */
export function createDatabase() {
  const pool = new Pool({
    application_name: "roadvant-api",
    connectionString: env.POSTGRES_URL,
    connectionTimeoutMillis: env.POSTGRES_CONNECTION_TIMEOUT_MS,
    idle_in_transaction_session_timeout:
      env.POSTGRES_IDLE_IN_TRANSACTION_TIMEOUT_MS,
    idleTimeoutMillis: env.POSTGRES_IDLE_TIMEOUT_MS,
    max: env.POSTGRES_POOL_MAX,
    statement_timeout: env.POSTGRES_STATEMENT_TIMEOUT_MS,
  });

  return drizzle({ client: pool, relations });
}

export const DATABASE_CONNECTION = Symbol("DATABASE_CONNECTION");

export const DatabaseProvider = {
  provide: DATABASE_CONNECTION,
  useFactory: createDatabase,
} satisfies Provider;

export const InjectDb = () => Inject(DATABASE_CONNECTION);

export type DatabaseService = ReturnType<typeof createDatabase>;

/**
 * The `TransactionHost` type parameter. Inject
 * `TransactionHost<DrizzleTransactionAdapter>` to get a `tx` handle typed as
 * the Drizzle client — the open transaction when one is running, the pooled
 * connection otherwise.
 */
export type DrizzleTransactionAdapter =
  TransactionalAdapterDrizzleOrm<DatabaseService>;
