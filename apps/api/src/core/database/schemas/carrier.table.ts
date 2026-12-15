import { CARRIER_STATUSES } from "@roadvant/shared/carriers";
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { organizations, users } from "./auth.table";

export const carrierStatus = pgEnum("carrier_status", CARRIER_STATUSES);

/**
 * Trucking companies an organization hires to move its loads. MC and DOT
 * numbers are stored normalized (digits, no leading zeros) so uniqueness per
 * organization holds however they were typed.
 */
export const carriers = pgTable(
  "carriers",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text().notNull(),
    mcNumber: text("mc_number"),
    dotNumber: text("dot_number"),
    status: carrierStatus().default("active").notNull(),
    contactName: text("contact_name"),
    contactEmail: text("contact_email"),
    contactPhone: text("contact_phone"),
    /** Where load tenders and rate confirmations go. */
    dispatchEmail: text("dispatch_email"),
    notes: text(),
    /** Free time the broker grants the carrier; null mirrors the customer charge. */
    detentionFreeMinutes: integer("detention_free_minutes"),
    /** Hourly detention rate owed to the carrier; null mirrors the customer charge. */
    detentionRateCents: integer("detention_rate_cents"),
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
    unique("carriers_organization_id_unique").on(
      table.organizationId,
      table.id
    ),
    uniqueIndex("carriers_organization_mc_number_uidx")
      .on(table.organizationId, table.mcNumber)
      .where(sql`${table.mcNumber} IS NOT NULL`),
    uniqueIndex("carriers_organization_dot_number_uidx")
      .on(table.organizationId, table.dotNumber)
      .where(sql`${table.dotNumber} IS NOT NULL`),
    index("carriers_organization_name_idx").on(
      table.organizationId,
      table.name
    ),
    index("carriers_created_by_idx").on(table.createdBy),
    check(
      "carriers_name_nonblank_check",
      sql`length(btrim(${table.name})) > 0`
    ),
    check(
      "carriers_numbers_normalized_check",
      sql`(${table.mcNumber} IS NULL OR ${table.mcNumber} ~ '^[1-9][0-9]{0,7}$') AND (${table.dotNumber} IS NULL OR ${table.dotNumber} ~ '^[1-9][0-9]{0,7}$')`
    ),
    check(
      "carriers_detention_terms_check",
      sql`(${table.detentionFreeMinutes} IS NULL OR ${table.detentionFreeMinutes} >= 0) AND (${table.detentionRateCents} IS NULL OR ${table.detentionRateCents} >= 0)`
    ),
  ]
);

/**
 * A carrier's address book of drivers. Assignment still goes through an
 * email-based driver request; picking a carrier driver fills its email.
 */
export const carrierDrivers = pgTable(
  "carrier_drivers",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    carrierId: uuid("carrier_id").notNull(),
    name: text().notNull(),
    /** Lowercased, so one person has one entry per carrier. */
    email: text().notNull(),
    phone: text(),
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
      name: "carrier_drivers_organization_carrier_fk",
      columns: [table.organizationId, table.carrierId],
      foreignColumns: [carriers.organizationId, carriers.id],
    }).onDelete("cascade"),
    uniqueIndex("carrier_drivers_carrier_email_uidx").on(
      table.carrierId,
      table.email
    ),
    check(
      "carrier_drivers_name_nonblank_check",
      sql`length(btrim(${table.name})) > 0`
    ),
    check(
      "carrier_drivers_email_lowercase_check",
      sql`${table.email} = lower(${table.email})`
    ),
  ]
);

export type Carrier = typeof carriers.$inferSelect;

export type CarrierInsert = typeof carriers.$inferInsert;

export type CarrierDriver = typeof carrierDrivers.$inferSelect;

export type CarrierDriverInsert = typeof carrierDrivers.$inferInsert;
