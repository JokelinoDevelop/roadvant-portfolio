import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * `Idempotency-Key` records for `@IdempotentRoute()` handlers. A row with an
 * `owner` is an in-flight lock; a row with a `response` and no owner is a
 * completed result replayed to retries. A row past `expires_at` no longer
 * exists for the store, whether or not the sweep has deleted it yet.
 */
export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    /**
     * SHA-256 of `key`, hex. Keys can outgrow a btree index entry, so the
     * hash is the primary key and `key` is compared as well.
     */
    keyHash: text("key_hash").primaryKey(),
    /** The package-built key: scope, client key and handler. */
    key: text().notNull(),
    /** The attempt holding the lock; null once completed. */
    owner: text(),
    fingerprint: text().notNull(),
    /** The stored response as JSON text, kept byte-exact for replay. */
    response: text(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("idempotency_keys_expires_at_idx").on(table.expiresAt)]
);
