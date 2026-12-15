import {
  DELIVERY_MESSAGE_SENDER_ROLES,
  MAX_DELIVERY_MESSAGE_LENGTH,
} from "@roadvant/shared/delivery-messages";
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth.table";
import { deliveries } from "./delivery.table";

export const deliveryMessageRole = pgEnum(
  "delivery_message_role",
  DELIVERY_MESSAGE_SENDER_ROLES
);

/**
 * One chat message on a delivery's thread between the broker's team and the
 * delivery's driver. Messages are immutable; the thread is ordered by
 * `(created_at, id)`, which is also the keyset for paging and read markers.
 */
export const deliveryMessages = pgTable(
  "delivery_messages",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    deliveryId: uuid("delivery_id").notNull(),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id),
    senderRole: deliveryMessageRole("sender_role").notNull(),
    body: text().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    // A message can only belong to a delivery of its own organization.
    foreignKey({
      name: "delivery_messages_organization_delivery_fk",
      columns: [table.organizationId, table.deliveryId],
      foreignColumns: [deliveries.organizationId, deliveries.id],
    }).onDelete("cascade"),
    index("delivery_messages_delivery_created_idx").on(
      table.deliveryId,
      table.createdAt.desc(),
      table.id.desc()
    ),
    check(
      "delivery_messages_body_length_check",
      sql`char_length(${table.body}) BETWEEN 1 AND ${sql.raw(String(MAX_DELIVERY_MESSAGE_LENGTH))}`
    ),
  ]
);

/**
 * How far one participant has read a delivery's thread: the newest message
 * they have seen, by thread order. `role` is the side they read as, so the
 * other side's "Seen" marker ignores readers from their own side.
 */
export const deliveryMessageReads = pgTable(
  "delivery_message_reads",
  {
    organizationId: uuid("organization_id").notNull(),
    deliveryId: uuid("delivery_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: deliveryMessageRole().notNull(),
    lastReadMessageId: uuid("last_read_message_id").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "delivery_message_reads_pk",
      columns: [table.deliveryId, table.userId],
    }),
    foreignKey({
      name: "delivery_message_reads_last_read_message_fk",
      columns: [table.lastReadMessageId],
      foreignColumns: [deliveryMessages.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "delivery_message_reads_organization_delivery_fk",
      columns: [table.organizationId, table.deliveryId],
      foreignColumns: [deliveries.organizationId, deliveries.id],
    }).onDelete("cascade"),
  ]
);

export type DeliveryMessage = typeof deliveryMessages.$inferSelect;
