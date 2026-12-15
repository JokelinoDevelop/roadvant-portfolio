import { sql } from "drizzle-orm";
import {
  check,
  integer,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { customerLocations } from "./customer-location.table";
import { deliveryStopType } from "./delivery.table";

/**
 * How long trucks usually stay at a facility, per stop type: the stored
 * figures shown on facilities and in the stop picker. Updated when a visit
 * there closes (`customers/locations`), never computed on page view.
 */
export const customerLocationDwell = pgTable(
  "customer_location_dwell",
  {
    customerLocationId: uuid("customer_location_id")
      .notNull()
      .references(() => customerLocations.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").notNull(),
    stopType: deliveryStopType("stop_type").notNull(),
    /** Every stay counted: closed visits, and recorded stays without one. */
    visitCount: integer("visit_count").notNull(),
    /** Median of the most recent stays, in whole minutes. */
    typicalDwellMinutes: integer("typical_dwell_minutes").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.customerLocationId, table.stopType] }),
    check(
      "customer_location_dwell_figures_check",
      sql`${table.visitCount} > 0 AND ${table.typicalDwellMinutes} >= 0`
    ),
  ]
);

export type CustomerLocationDwell = typeof customerLocationDwell.$inferSelect;
