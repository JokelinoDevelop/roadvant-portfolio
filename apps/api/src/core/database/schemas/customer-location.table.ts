import { sql } from "drizzle-orm";
import {
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { geographyPointColumn, geographyPolygonColumn } from "../geography";
import { customers } from "./customer.table";
import { geocodeStatus } from "./geocode-status.enum";

/**
 * A customer's facility (distribution center, plant, store) that stops are
 * planned from. Stops copy its address, zone and instructions when it is
 * picked, so later edits here never change a booked load.
 */
export const customerLocations = pgTable(
  "customer_locations",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    name: text().notNull(),
    street: text().notNull(),
    city: text().notNull(),
    region: text(),
    postalCode: text("postal_code"),
    country: text().notNull(),
    timeZone: text("time_zone").notNull(),
    latitude: doublePrecision(),
    longitude: doublePrecision(),
    geocodeStatus: geocodeStatus("geocode_status").default("pending").notNull(),
    /**
     * The coordinates as a PostGIS point, generated from latitude/longitude
     * (which stay the source of truth). Null until geocoded.
     */
    geoPosition: geographyPointColumn("geo_position").generatedAlwaysAs(
      sql`CASE WHEN latitude IS NULL OR longitude IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography END`
    ),
    /** Arrival circle radius; null means the default radius. Ignored when an outline is set. */
    arrivalRadiusMeters: integer("arrival_radius_meters"),
    /** Arrival area drawn around the facility; replaces the circle when set. */
    arrivalOutline: geographyPolygonColumn("arrival_outline"),
    /** Free text for v1, e.g. "Mon–Fri 06:00–14:00, closed holidays". */
    receivingHours: text("receiving_hours"),
    dockNotes: text("dock_notes"),
    /** Copied into a stop's instructions when the location is picked. */
    defaultInstructions: text("default_instructions"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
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
      name: "customer_locations_organization_customer_fk",
      columns: [table.organizationId, table.customerId],
      foreignColumns: [customers.organizationId, customers.id],
    }).onDelete("cascade"),
    index("customer_locations_customer_name_idx").on(
      table.customerId,
      table.name
    ),
    index("customer_locations_geocode_pending_idx")
      .on(table.updatedAt)
      .where(
        sql`${table.geocodeStatus} = 'pending' AND ${table.archivedAt} IS NULL`
      ),
    // For spatial searches (facilities near a point); stops need none.
    index("customer_locations_geo_position_gist_idx").using(
      "gist",
      table.geoPosition
    ),
    index("customer_locations_arrival_outline_gist_idx").using(
      "gist",
      table.arrivalOutline
    ),
    check(
      "customer_locations_arrival_radius_check",
      sql`${table.arrivalRadiusMeters} IS NULL OR ${table.arrivalRadiusMeters} BETWEEN 50 AND 5000`
    ),
    check(
      "customer_locations_required_text_check",
      sql`length(btrim(${table.name})) > 0 AND length(btrim(${table.street})) > 0 AND length(btrim(${table.city})) > 0 AND length(btrim(${table.country})) > 0`
    ),
    check(
      "customer_locations_coordinates_resolved_check",
      sql`(${table.geocodeStatus} = 'resolved') = (${table.latitude} IS NOT NULL AND ${table.longitude} IS NOT NULL) AND (${table.latitude} IS NULL) = (${table.longitude} IS NULL)`
    ),
    check(
      "customer_locations_coordinates_range_check",
      sql`(${table.latitude} IS NULL OR ${table.latitude} BETWEEN -90 AND 90) AND (${table.longitude} IS NULL OR ${table.longitude} BETWEEN -180 AND 180)`
    ),
  ]
);

export type CustomerLocation = typeof customerLocations.$inferSelect;
