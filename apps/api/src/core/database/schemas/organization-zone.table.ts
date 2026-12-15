import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { geographyPointColumn, geographyPolygonColumn } from "../geography";
import { organizations, users } from "./auth.table";
import { deliveryTrackingSessions } from "./delivery-tracking.table";
import { deliveries } from "./delivery.table";

export const organizationZoneKind = pgEnum("organization_zone_kind", [
  "yard",
  "rest_area",
  "restricted",
  "other",
]);

/**
 * A place the company itself cares about (its yard, a rest area, an area
 * trucks must not enter). Its area uses the same columns as a facility's
 * arrival area: a center with a radius, or an outline, so the same SQL
 * fragments decide containment (`geofences/arrival-area.sql.ts`).
 */
export const organizationZones = pgTable(
  "organization_zones",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text().notNull(),
    kind: organizationZoneKind().notNull(),
    /** Center of a circular zone (and a label point for an outlined one). */
    latitude: doublePrecision().notNull(),
    longitude: doublePrecision().notNull(),
    geoPosition: geographyPointColumn("geo_position").generatedAlwaysAs(
      sql`ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography`
    ),
    /** Radius of a circular zone; ignored when an outline is set. */
    arrivalRadiusMeters: integer("arrival_radius_meters"),
    arrivalOutline: geographyPolygonColumn("arrival_outline"),
    notifyOnEnter: boolean("notify_on_enter").default(false).notNull(),
    notifyOnExit: boolean("notify_on_exit").default(false).notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("organization_zones_organization_id_uidx").on(
      table.organizationId,
      table.id
    ),
    index("organization_zones_active_idx")
      .on(table.organizationId, table.name)
      .where(sql`${table.archivedAt} IS NULL`),
    index("organization_zones_geo_position_gist_idx").using(
      "gist",
      table.geoPosition
    ),
    index("organization_zones_arrival_outline_gist_idx").using(
      "gist",
      table.arrivalOutline
    ),
    check(
      "organization_zones_shape_check",
      sql`${table.arrivalOutline} IS NOT NULL OR ${table.arrivalRadiusMeters} IS NOT NULL`
    ),
    check(
      "organization_zones_radius_check",
      sql`${table.arrivalRadiusMeters} IS NULL OR ${table.arrivalRadiusMeters} BETWEEN 50 AND 5000`
    ),
    check(
      "organization_zones_name_check",
      sql`length(btrim(${table.name})) > 0`
    ),
    check(
      "organization_zones_coordinates_check",
      sql`${table.latitude} BETWEEN -90 AND 90 AND ${table.longitude} BETWEEN -180 AND 180`
    ),
  ]
);

/**
 * A truck's stay in a company zone, recorded by the geofence engine with the
 * same rules as a stop visit (shorter dwell). Belongs to the delivery whose
 * session saw it; survives the point purge like stop visits.
 */
export const zoneVisits = pgTable(
  "zone_visits",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    deliveryId: uuid("delivery_id").notNull(),
    sessionId: uuid("session_id").references(
      () => deliveryTrackingSessions.id,
      { onDelete: "set null" }
    ),
    zoneId: uuid("zone_id").notNull(),
    enteredAt: timestamp("entered_at", { withTimezone: true }).notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    lastInsideAt: timestamp("last_inside_at", { withTimezone: true }).notNull(),
    exitedAt: timestamp("exited_at", { withTimezone: true }),
    exitPendingSince: timestamp("exit_pending_since", { withTimezone: true }),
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
      name: "zone_visits_delivery_organization_fk",
      columns: [table.organizationId, table.deliveryId],
      foreignColumns: [deliveries.organizationId, deliveries.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "zone_visits_zone_organization_fk",
      columns: [table.organizationId, table.zoneId],
      foreignColumns: [organizationZones.organizationId, organizationZones.id],
    }).onDelete("cascade"),
    uniqueIndex("zone_visits_session_zone_entered_uidx").on(
      table.sessionId,
      table.zoneId,
      table.enteredAt
    ),
    uniqueIndex("zone_visits_one_open_per_session_zone_uidx")
      .on(table.sessionId, table.zoneId)
      .where(sql`${table.exitedAt} IS NULL`),
    index("zone_visits_delivery_entered_idx").on(
      table.deliveryId,
      table.enteredAt
    ),
    check(
      "zone_visits_time_order_check",
      sql`${table.lastInsideAt} >= ${table.enteredAt} AND (${table.exitedAt} IS NULL OR ${table.exitedAt} = ${table.lastInsideAt})`
    ),
    check(
      "zone_visits_closed_confirmed_check",
      sql`${table.exitedAt} IS NULL OR ${table.confirmedAt} IS NOT NULL`
    ),
    check(
      "zone_visits_exit_pending_check",
      sql`${table.exitPendingPoints} >= 0 AND (${table.exitPendingSince} IS NULL) = (${table.exitPendingPoints} = 0)`
    ),
  ]
);

export type OrganizationZone = typeof organizationZones.$inferSelect;

export type ZoneVisitInsert = typeof zoneVisits.$inferInsert;
