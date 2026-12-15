import { sql } from "drizzle-orm";
import {
  check,
  doublePrecision,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { geographyPointColumn } from "../geography";
import { organizations, users } from "./auth.table";
import { geocodeStatus } from "./geocode-status.enum";

/**
 * The organization's own drivers: people it runs loads with directly rather
 * than through a carrier. A roster driver is an address, not a login:
 * assigning one sends a driver request to their email, which they accept in
 * the driver app with their own account.
 */
export const rosterDrivers = pgTable(
  "roster_drivers",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text().notNull(),
    /** Lowercased, so one person has one entry per organization. */
    email: text().notNull(),
    phone: text(),
    /** Unit numbers of the equipment the driver usually runs; prefill a load's. */
    truckNumber: text("truck_number"),
    trailerNumber: text("trailer_number"),
    notes: text(),
    /**
     * Until when the driver is off duty (time off, rest, leave); null or
     * past means on duty. Ranked last and marked in the driver picker.
     */
    offDutyUntil: timestamp("off_duty_until", { withTimezone: true }),
    /**
     * Where the driver is based, an optional fallback origin when ranking
     * drivers for a load. City, region and country are set together; street
     * and postal code are optional, so a city is enough to place it.
     * `homeGeocodeStatus` is null exactly when there is no home base.
     */
    homeStreet: text("home_street"),
    homeCity: text("home_city"),
    homeRegion: text("home_region"),
    homePostalCode: text("home_postal_code"),
    homeCountry: text("home_country"),
    homeLatitude: doublePrecision("home_latitude"),
    homeLongitude: doublePrecision("home_longitude"),
    homeGeocodeStatus: geocodeStatus("home_geocode_status"),
    /** The home base as a PostGIS point, generated from its coordinates. */
    homePosition: geographyPointColumn("home_position").generatedAlwaysAs(
      sql`CASE WHEN home_latitude IS NULL OR home_longitude IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint(home_longitude, home_latitude), 4326)::geography END`
    ),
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
    unique("roster_drivers_organization_id_unique").on(
      table.organizationId,
      table.id
    ),
    uniqueIndex("roster_drivers_organization_email_uidx").on(
      table.organizationId,
      table.email
    ),
    index("roster_drivers_organization_name_idx").on(
      table.organizationId,
      table.name
    ),
    index("roster_drivers_created_by_idx").on(table.createdBy),
    index("roster_drivers_home_geocode_pending_idx")
      .on(table.updatedAt)
      .where(
        sql`${table.homeGeocodeStatus} = 'pending' AND ${table.archivedAt} IS NULL`
      ),
    check(
      "roster_drivers_name_nonblank_check",
      sql`length(btrim(${table.name})) > 0`
    ),
    check(
      "roster_drivers_email_lowercase_check",
      sql`${table.email} = lower(${table.email})`
    ),
    check(
      "roster_drivers_equipment_numbers_check",
      sql`(${table.truckNumber} IS NULL OR length(btrim(${table.truckNumber})) BETWEEN 1 AND 20) AND (${table.trailerNumber} IS NULL OR length(btrim(${table.trailerNumber})) BETWEEN 1 AND 20)`
    ),
    check(
      "roster_drivers_home_base_complete_check",
      sql`num_nulls(${table.homeCity}, ${table.homeRegion}, ${table.homeCountry}, ${table.homeGeocodeStatus}) IN (0, 4) AND (${table.homeCity} IS NOT NULL OR (${table.homeStreet} IS NULL AND ${table.homePostalCode} IS NULL))`
    ),
    check(
      "roster_drivers_home_base_text_check",
      sql`(${table.homeCity} IS NULL OR (length(btrim(${table.homeCity})) > 0 AND length(btrim(${table.homeRegion})) > 0 AND length(btrim(${table.homeCountry})) > 0)) AND (${table.homeStreet} IS NULL OR length(btrim(${table.homeStreet})) > 0) AND (${table.homePostalCode} IS NULL OR length(btrim(${table.homePostalCode})) > 0)`
    ),
    check(
      "roster_drivers_home_coordinates_resolved_check",
      sql`coalesce(${table.homeGeocodeStatus} = 'resolved', false) = (${table.homeLatitude} IS NOT NULL AND ${table.homeLongitude} IS NOT NULL) AND (${table.homeLatitude} IS NULL) = (${table.homeLongitude} IS NULL)`
    ),
    check(
      "roster_drivers_home_coordinates_range_check",
      sql`(${table.homeLatitude} IS NULL OR ${table.homeLatitude} BETWEEN -90 AND 90) AND (${table.homeLongitude} IS NULL OR ${table.homeLongitude} BETWEEN -180 AND 180)`
    ),
  ]
);

export type RosterDriver = typeof rosterDrivers.$inferSelect;

export type RosterDriverInsert = typeof rosterDrivers.$inferInsert;
