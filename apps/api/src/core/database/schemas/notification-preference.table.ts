import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { organizations, users } from "./auth.table";
import { notificationKind } from "./notification.table";

/**
 * A person's choice for one notification kind in one organization. No row
 * means the default (`notifications/preferences/notification-preference-defaults.ts`).
 */
export const notificationPreferences = pgTable(
  "notification_preferences",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    kind: notificationKind().notNull(),
    inApp: boolean("in_app").notNull(),
    email: boolean().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "notification_preferences_pk",
      columns: [table.userId, table.organizationId, table.kind],
    }),
  ]
);

/**
 * When a person works, in their organization's time zone. While `enabled`, a
 * notification written outside these hours is not emailed. No row means off.
 */
export const notificationEmailHours = pgTable(
  "notification_email_hours",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    enabled: boolean().notNull(),
    /** Minutes after local midnight when work starts. */
    startMinute: integer("start_minute").notNull(),
    /** Minutes after local midnight when work ends; 1440 is midnight. */
    endMinute: integer("end_minute").notNull(),
    /** ISO weekdays worked: 1 is Monday, 7 is Sunday. */
    days: integer().array().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "notification_email_hours_pk",
      columns: [table.userId, table.organizationId],
    }),
    check(
      "notification_email_hours_minutes_check",
      sql`${table.startMinute} >= 0 AND ${table.endMinute} <= 1440 AND ${table.startMinute} < ${table.endMinute}`
    ),
    check(
      "notification_email_hours_days_check",
      sql`cardinality(${table.days}) BETWEEN 1 AND 7 AND ${table.days} <@ ARRAY[1, 2, 3, 4, 5, 6, 7]`
    ),
  ]
);
