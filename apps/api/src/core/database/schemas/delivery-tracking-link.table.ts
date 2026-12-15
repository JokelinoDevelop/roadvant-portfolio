import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth.table";
import { deliveries } from "./delivery.table";

/**
 * A revocable public link that shows one delivery's live status without a
 * login. Only the SHA-256 hash of the token is stored; the token itself
 * exists once, in the creation response. Expiry is derived from the delivery
 * (see `tracking-link-expiry.ts`), so there is no stored expiry to drift.
 */
export const deliveryTrackingLinks = pgTable(
  "delivery_tracking_links",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    deliveryId: uuid("delivery_id").notNull(),
    /** Broker-chosen name for the recipient, e.g. "Receiver dock". */
    label: text(),
    /** The address the link was emailed to, for the approach email; null when not emailed. */
    recipientEmail: text("recipient_email"),
    tokenHash: text("token_hash").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    lastViewedAt: timestamp("last_viewed_at", { withTimezone: true }),
    viewCount: integer("view_count").default(0).notNull(),
  },
  (table) => [
    foreignKey({
      name: "delivery_tracking_links_delivery_organization_fk",
      columns: [table.organizationId, table.deliveryId],
      foreignColumns: [deliveries.organizationId, deliveries.id],
    }).onDelete("cascade"),
    uniqueIndex("delivery_tracking_links_token_hash_uidx").on(table.tokenHash),
    index("delivery_tracking_links_delivery_idx").on(
      table.deliveryId,
      table.createdAt
    ),
    check(
      "delivery_tracking_links_view_count_nonnegative_check",
      sql`${table.viewCount} >= 0`
    ),
  ]
);

export type DeliveryTrackingLink = typeof deliveryTrackingLinks.$inferSelect;

export type DeliveryTrackingLinkInsert =
  typeof deliveryTrackingLinks.$inferInsert;

/**
 * An "arriving in about 30 minutes" email owed to a tracking link's
 * recipient for one stop, sent by a background job. The pair is unique, so
 * a stop is announced once per link. A sent row is no proof of delivery.
 */
export const trackingLinkApproachEmails = pgTable(
  "tracking_link_approach_emails",
  {
    id: uuid().defaultRandom().primaryKey(),
    linkId: uuid("link_id")
      .notNull()
      .references(() => deliveryTrackingLinks.id, { onDelete: "cascade" }),
    stopId: uuid("stop_id").notNull(),
    status: text({ enum: ["pending", "sent", "failed"] })
      .default("pending")
      .notNull(),
    attempts: integer().default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("tracking_link_approach_emails_link_stop_uidx").on(
      table.linkId,
      table.stopId
    ),
    index("tracking_link_approach_emails_pending_idx")
      .on(table.createdAt)
      .where(sql`${table.status} = 'pending'`),
    check(
      "tracking_link_approach_emails_attempts_check",
      sql`${table.attempts} BETWEEN 0 AND 3`
    ),
  ]
);
