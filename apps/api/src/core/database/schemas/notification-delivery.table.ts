import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgEnum,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { notifications } from "./notification.table";

export const notificationChannel = pgEnum("notification_channel", [
  "push",
  "email",
]);

export const notificationDeliveryStatus = pgEnum(
  "notification_delivery_status",
  ["pending", "sent", "failed", "skipped"]
);

/**
 * One notification sent over one optional channel. The row is written with
 * the notification and is the source of truth: a job only carries its id, and
 * a reconciler re-enqueues whatever is still pending.
 */
export const notificationDeliveries = pgTable(
  "notification_deliveries",
  {
    id: uuid().defaultRandom().primaryKey(),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    channel: notificationChannel().notNull(),
    status: notificationDeliveryStatus().default("pending").notNull(),
    attemptCount: integer("attempt_count").default(0).notNull(),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("notification_deliveries_notification_channel_uidx").on(
      table.notificationId,
      table.channel
    ),
    // The reconciler reads pending rows per channel, oldest first.
    index("notification_deliveries_pending_idx")
      .on(table.channel, table.createdAt)
      .where(sql`${table.status} = 'pending'`),
  ]
);

export type NotificationDelivery = typeof notificationDeliveries.$inferSelect;
