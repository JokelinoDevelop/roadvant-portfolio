import type { TransactionHost } from "@nestjs-cls/transactional";
import { sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "./database.provider";

/** Raised when the timeout is lifted outside a transaction, where it would be a no-op. */
export class StatementTimeoutOutsideTransactionError extends Error {
  constructor() {
    super("withStatementTimeout must run inside a transaction");

    this.name = "StatementTimeoutOutsideTransactionError";
  }
}

/**
 * Lifts the pool's `statement_timeout` for the rest of the open transaction,
 * for the few jobs whose statements are long by design (an organization's
 * cascading delete). `SET LOCAL` ends with the transaction, so the connection
 * goes back to the pool with the default timeout.
 *
 * Throws outside a transaction: there `SET LOCAL` only warns and does nothing.
 */
export async function withStatementTimeout(
  txHost: TransactionHost<DrizzleTransactionAdapter>,
  timeoutMs: number
) {
  if (!txHost.isTransactionActive()) {
    throw new StatementTimeoutOutsideTransactionError();
  }

  // `SET` takes no bind parameters; the value is an integer we own.
  await txHost.tx.execute(
    sql.raw(`set local statement_timeout = ${Math.trunc(timeoutMs)}`)
  );
}
