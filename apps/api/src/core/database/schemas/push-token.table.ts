import {
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { sessions, users } from "./auth.table";

export const pushTokenPlatform = pgEnum("push_token_platform", [
  "ios",
  "android",
]);

/**
 * A phone's Expo push token and the session signed in on it. A token belongs
 * to one session at a time: registering it from another moves it, and ending
 * the session (signing out, or revoking it) deletes it, so a shared phone
 * never receives the previous driver's pushes.
 */
export const pushTokens = pgTable(
  "push_tokens",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    token: text().notNull().unique("push_tokens_token_uidx"),
    platform: pushTokenPlatform().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("push_tokens_user_idx").on(table.userId),
    index("push_tokens_session_idx").on(table.sessionId),
  ]
);

export type PushToken = typeof pushTokens.$inferSelect;
