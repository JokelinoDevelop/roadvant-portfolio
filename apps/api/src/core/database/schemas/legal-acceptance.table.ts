import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { users } from "./auth.table";

/**
 * A user accepting the terms of service and privacy policy at the given
 * versions. Append-only: the newest row is the user's current acceptance, and
 * older rows remain as the record of what they agreed to and when.
 */
export const legalAcceptances = pgTable(
  "legal_acceptances",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    termsVersion: text("terms_version").notNull(),
    privacyVersion: text("privacy_version").notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("legal_acceptances_user_accepted_idx").on(
      table.userId,
      table.acceptedAt.desc()
    ),
  ]
);
