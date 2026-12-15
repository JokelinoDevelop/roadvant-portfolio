import {
  foreignKey,
  integer,
  pgTable,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { deliveries } from "./delivery.table";

/**
 * A closed delivery's trip figures, saved when its recorded route is purged
 * after the retention period (`deliveries/tracking/retention`). The trip
 * summary reads this row instead of computing from points that no longer
 * exist; stop visits come from the stops and are never purged.
 */
export const deliveryRouteSummaries = pgTable(
  "delivery_route_summaries",
  {
    deliveryId: uuid("delivery_id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    trackedFrom: timestamp("tracked_from", { withTimezone: true }),
    trackedUntil: timestamp("tracked_until", { withTimezone: true }),
    distanceMeters: integer("distance_meters").notNull(),
    drivingMinutes: integer("driving_minutes").notNull(),
    stoppedMinutes: integer("stopped_minutes").notNull(),
    untrackedMinutes: integer("untracked_minutes").notNull(),
    stopPeriodCount: integer("stop_period_count").notNull(),
    sampleCount: integer("sample_count").notNull(),
    discardedSampleCount: integer("discarded_sample_count").notNull(),
    routeHistoryRemovedAt: timestamp("route_history_removed_at", {
      withTimezone: true,
    }).notNull(),
  },
  (table) => [
    foreignKey({
      name: "delivery_route_summaries_delivery_fk",
      columns: [table.organizationId, table.deliveryId],
      foreignColumns: [deliveries.organizationId, deliveries.id],
    }).onDelete("cascade"),
  ]
);
