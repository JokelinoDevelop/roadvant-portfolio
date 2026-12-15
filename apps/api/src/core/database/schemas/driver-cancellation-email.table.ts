import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth.table";
import { driverRequests } from "./delivery.table";

export const cancellationEmailStatus = pgEnum("cancellation_email_status", [
  "queued",
  "sending",
  "sent",
  "failed",
  "unavailable",
]);

/** One durable intent and delivery outcome per cancelled assignment. */
export const driverCancellationEmails = pgTable(
  "driver_cancellation_emails",
  {
    requestId: uuid("request_id")
      .primaryKey()
      .references(() => driverRequests.id),
    recipientId: uuid("recipient_id")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    status: cancellationEmailStatus().default("queued").notNull(),
    attemptCount: integer("attempt_count").default(0).notNull(),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    claimExpiresAt: timestamp("claim_expires_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    failureSummary: text("failure_summary"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("driver_cancellation_emails_recovery_idx").on(
      table.status,
      table.nextAttemptAt,
      table.claimExpiresAt
    ),
    check(
      "driver_cancellation_emails_attempt_count_check",
      sql`${table.attemptCount} >= 0 AND ${table.attemptCount} <= 3`
    ),
  ]
);
