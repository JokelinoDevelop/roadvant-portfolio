import { NOTIFICATION_KINDS } from "@roadvant/shared/notifications";
import type { NotificationPayload } from "@roadvant/shared/notifications";
import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { organizations, users } from "./auth.table";
import { deliveries } from "./delivery.table";

export const notificationKind = pgEnum("notification_kind", NOTIFICATION_KINDS);

/**
 * One notification for one recipient. Rows are written in the transaction of
 * the change that caused them; `(recipient_user_id, dedupe_key)` makes each
 * occurrence notify a person at most once.
 */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    recipientUserId: uuid("recipient_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: notificationKind().notNull(),
    deliveryId: uuid("delivery_id"),
    payload: jsonb().$type<NotificationPayload>().notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (table) => [
    // A notification can only point at a delivery of its own organization.
    foreignKey({
      name: "notifications_organization_delivery_fk",
      columns: [table.organizationId, table.deliveryId],
      foreignColumns: [deliveries.organizationId, deliveries.id],
    }).onDelete("cascade"),
    uniqueIndex("notifications_recipient_dedupe_uidx").on(
      table.recipientUserId,
      table.dedupeKey
    ),
    index("notifications_recipient_organization_created_idx").on(
      table.recipientUserId,
      table.organizationId,
      table.createdAt.desc(),
      table.id.desc()
    ),
    index("notifications_recipient_organization_unread_idx")
      .on(table.recipientUserId, table.organizationId)
      .where(sql`${table.readAt} IS NULL`),
    // The detector skips occurrences an organization was already told about.
    index("notifications_dedupe_idx").on(table.dedupeKey),
    // Retention cleanup deletes the oldest rows first.
    index("notifications_created_idx").on(table.createdAt),
  ]
);

export type Notification = typeof notifications.$inferSelect;

export type NotificationInsert = typeof notifications.$inferInsert;
