import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth.table";
import { deliveries, deliveryStops } from "./delivery.table";

/**
 * A delay notice a dispatcher emailed to the customer's contacts: which stop
 * it was about and the estimate they were given, so the load page can tell
 * whether the customer knows about the current delay. One row per send,
 * listing only the recipients the mail server accepted.
 */
export const deliveryCustomerNotices = pgTable(
  "delivery_customer_notices",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    deliveryId: uuid("delivery_id").notNull(),
    /** Null once the stop leaves the plan; `stopLabel` keeps its name. */
    stopId: uuid("stop_id").references(() => deliveryStops.id, {
      onDelete: "set null",
    }),
    stopLabel: text("stop_label").notNull(),
    /** The arrival estimate the customer was told. */
    etaAt: timestamp("eta_at", { withTimezone: true }).notNull(),
    /** How far past the window's end that estimate was; null without a window end. */
    minutesAfterWindow: integer("minutes_after_window"),
    recipients: text().array().notNull(),
    message: text(),
    /** Whether each recipient got a tracking link made for them. */
    includedTrackingLink: boolean("included_tracking_link").notNull(),
    /** The member who sent it; null for one sent automatically. */
    sentBy: uuid("sent_by").references(() => users.id),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: "delivery_customer_notices_delivery_organization_fk",
      columns: [table.organizationId, table.deliveryId],
      foreignColumns: [deliveries.organizationId, deliveries.id],
    }).onDelete("cascade"),
    index("delivery_customer_notices_delivery_sent_idx").on(
      table.deliveryId,
      table.sentAt
    ),
    check(
      "delivery_customer_notices_recipients_check",
      sql`cardinality(${table.recipients}) >= 1`
    ),
  ]
);

export type DeliveryCustomerNotice =
  typeof deliveryCustomerNotices.$inferSelect;
