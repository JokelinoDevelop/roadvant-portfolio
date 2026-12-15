import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { customerLocations } from "./customer-location.table";
import { deliveryTrackingSessions } from "./delivery-tracking.table";
import { deliveries, deliveryStops } from "./delivery.table";

/**
 * A fact recorded by the geofence engine: the truck was inside a stop's
 * arrival area from `enteredAt` until `exitedAt`. Decisions (arrival times,
 * detention, statistics) read visits; detection never depends on them.
 *
 * An open visit (`exitedAt` null) is the engine's state for that stop, its
 * pending exit included. A visit that ends before the arrival dwell is a
 * drive-by and is deleted, so every closed visit is confirmed. Visits belong
 * to the delivery: they survive the purge of the session's points (the
 * session reference becomes null) and go only with the delivery.
 */
export const stopVisits = pgTable(
  "stop_visits",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    deliveryId: uuid("delivery_id").notNull(),
    sessionId: uuid("session_id").references(
      () => deliveryTrackingSessions.id,
      { onDelete: "set null" }
    ),
    stopId: uuid("stop_id")
      .notNull()
      .references(() => deliveryStops.id, { onDelete: "cascade" }),
    /** The facility the stop was planned from, for facility statistics. */
    customerLocationId: uuid("customer_location_id").references(
      () => customerLocations.id,
      { onDelete: "set null" }
    ),
    /** Capture time of the first point inside the arrival area. */
    enteredAt: timestamp("entered_at", { withTimezone: true }).notNull(),
    /** Capture time at which the arrival dwell was satisfied. */
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    /** Capture time of the latest point inside the exit boundary. */
    lastInsideAt: timestamp("last_inside_at", { withTimezone: true }).notNull(),
    /** The last inside capture time, once the exit was confirmed. */
    exitedAt: timestamp("exited_at", { withTimezone: true }),
    /** First capture time outside the exit boundary since `lastInsideAt`. */
    exitPendingSince: timestamp("exit_pending_since", { withTimezone: true }),
    /** Accepted points outside the exit boundary since `lastInsideAt`. */
    exitPendingPoints: integer("exit_pending_points").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    foreignKey({
      name: "stop_visits_delivery_organization_fk",
      columns: [table.organizationId, table.deliveryId],
      foreignColumns: [deliveries.organizationId, deliveries.id],
    }).onDelete("cascade"),
    uniqueIndex("stop_visits_session_stop_entered_uidx").on(
      table.sessionId,
      table.stopId,
      table.enteredAt
    ),
    uniqueIndex("stop_visits_one_open_per_session_stop_uidx")
      .on(table.sessionId, table.stopId)
      .where(sql`${table.exitedAt} IS NULL`),
    index("stop_visits_delivery_entered_idx").on(
      table.deliveryId,
      table.enteredAt
    ),
    index("stop_visits_customer_location_exited_idx")
      .on(table.customerLocationId, table.exitedAt)
      .where(sql`${table.exitedAt} IS NOT NULL`),
    check(
      "stop_visits_time_order_check",
      sql`${table.lastInsideAt} >= ${table.enteredAt} AND (${table.confirmedAt} IS NULL OR ${table.confirmedAt} >= ${table.enteredAt}) AND (${table.exitedAt} IS NULL OR ${table.exitedAt} = ${table.lastInsideAt})`
    ),
    check(
      "stop_visits_closed_confirmed_check",
      sql`${table.exitedAt} IS NULL OR ${table.confirmedAt} IS NOT NULL`
    ),
    check(
      "stop_visits_exit_pending_check",
      sql`${table.exitPendingPoints} >= 0 AND (${table.exitPendingSince} IS NULL) = (${table.exitPendingPoints} = 0)`
    ),
  ]
);

export type StopVisit = typeof stopVisits.$inferSelect;

export type StopVisitInsert = typeof stopVisits.$inferInsert;
