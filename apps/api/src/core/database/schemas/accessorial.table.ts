import {
  ACCESSORIAL_KINDS,
  ACCESSORIAL_PARTIES,
  ACCESSORIAL_STATUSES,
  DEFAULT_ACCESSORIAL_CURRENCY,
  DEFAULT_DETENTION_FREE_MINUTES,
  DEFAULT_DETENTION_ROUNDING_MINUTES,
} from "@roadvant/shared/accessorials";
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
import { carriers } from "./carrier.table";
import { deliveries, deliveryStops } from "./delivery.table";
import { stopProofFiles } from "./proof-of-delivery.table";

export const accessorialKind = pgEnum("accessorial_kind", ACCESSORIAL_KINDS);

export const accessorialParty = pgEnum(
  "accessorial_party",
  ACCESSORIAL_PARTIES
);

export const accessorialStatus = pgEnum(
  "accessorial_status",
  ACCESSORIAL_STATUSES
);

/**
 * Where a detention row's rules came from when it was calculated. `carrier`
 * marks a payable row priced with the carrier's own detention terms.
 */
export const detentionRuleSource = pgEnum("detention_rule_source", [
  "organization",
  "customer",
  "carrier",
]);

/**
 * Organization defaults for accessorial charges. A missing row means every
 * default applies; without an hourly rate, detention is not calculated.
 */
export const organizationAccessorialSettings = pgTable(
  "organization_accessorial_settings",
  {
    organizationId: uuid("organization_id")
      .primaryKey()
      .references(() => organizations.id, { onDelete: "cascade" }),
    /** ISO 4217 code every new charge of the organization is recorded in. */
    currency: text().default(DEFAULT_ACCESSORIAL_CURRENCY).notNull(),
    detentionFreeMinutes: integer("detention_free_minutes")
      .default(DEFAULT_DETENTION_FREE_MINUTES)
      .notNull(),
    detentionRateCents: integer("detention_rate_cents"),
    detentionRoundingMinutes: integer("detention_rounding_minutes")
      .default(DEFAULT_DETENTION_ROUNDING_MINUTES)
      .notNull(),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    check(
      "organization_accessorial_settings_currency_check",
      sql`${table.currency} ~ '^[A-Z]{3}$'`
    ),
    check(
      "organization_accessorial_settings_free_minutes_check",
      sql`${table.detentionFreeMinutes} >= 0`
    ),
    check(
      "organization_accessorial_settings_rate_check",
      sql`${table.detentionRateCents} IS NULL OR ${table.detentionRateCents} >= 0`
    ),
    check(
      "organization_accessorial_settings_rounding_check",
      sql`${table.detentionRoundingMinutes} BETWEEN 1 AND 60`
    ),
  ]
);

/**
 * Charges on top of the linehaul. Receivables are billed to the customer:
 * detention at a stop (calculated from the driver's taps) and lumper fees
 * (reported by the driver with a receipt). Payables are owed to the carrier:
 * detention created when the broker approves the matching receivable on a
 * load with a carrier. Detention rows snapshot the rules they were
 * calculated with, so later settings changes never rewrite history.
 */
export const deliveryAccessorials = pgTable(
  "delivery_accessorials",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    deliveryId: uuid("delivery_id").notNull(),
    stopId: uuid("stop_id")
      .notNull()
      .references(() => deliveryStops.id, { onDelete: "cascade" }),
    kind: accessorialKind().notNull(),
    party: accessorialParty().default("receivable").notNull(),
    status: accessorialStatus().default("pending").notNull(),
    /** The approved receivable a payable row was derived from (payable only). */
    sourceAccessorialId: uuid("source_accessorial_id"),
    /**
     * The carrier a payable is owed to: the load's carrier when it was
     * created. Kept on the row so a later carrier change never reassigns it.
     */
    carrierId: uuid("carrier_id"),
    /** Billable minutes after free time and rounding (detention only). */
    minutes: integer(),
    /** Hourly rate snapshot (detention only). */
    rateCents: integer("rate_cents"),
    /** Free-time snapshot (detention only). */
    freeMinutes: integer("free_minutes"),
    /** Rounding-increment snapshot (detention only). */
    roundingMinutes: integer("rounding_minutes"),
    ruleSource: detentionRuleSource("rule_source"),
    /** The counted wait window: from arrival (or a later appointment start) to departure. */
    waitStartedAt: timestamp("wait_started_at", { withTimezone: true }),
    waitEndedAt: timestamp("wait_ended_at", { withTimezone: true }),
    amountCents: integer("amount_cents").notNull(),
    currency: text().notNull(),
    /** The driver's receipt photo (lumper only). */
    receiptFileId: uuid("receipt_file_id").references(() => stopProofFiles.id, {
      onDelete: "cascade",
    }),
    /** How the driver paid, as they described it (lumper only). */
    paymentNote: text("payment_note"),
    /** The broker's latest explanation; required when adjusting. */
    note: text(),
    reportedBy: uuid("reported_by").references(() => users.id),
    /** Set once a broker changes the amount; recalculation stops from then on. */
    adjustedBy: uuid("adjusted_by").references(() => users.id),
    adjustedAt: timestamp("adjusted_at", { withTimezone: true }),
    decidedBy: uuid("decided_by").references(() => users.id),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    foreignKey({
      name: "delivery_accessorials_organization_delivery_fk",
      columns: [table.organizationId, table.deliveryId],
      foreignColumns: [deliveries.organizationId, deliveries.id],
    }).onDelete("cascade"),
    index("delivery_accessorials_delivery_idx").on(table.deliveryId),
    index("delivery_accessorials_stop_idx").on(table.stopId),
    index("delivery_accessorials_pending_delivery_idx")
      .on(table.deliveryId)
      .where(sql`${table.status} = 'pending'`),
    uniqueIndex("delivery_accessorials_detention_stop_party_uidx")
      .on(table.stopId, table.party)
      .where(sql`${table.kind} = 'detention'`),
    unique("delivery_accessorials_organization_id_unique").on(
      table.organizationId,
      table.id
    ),
    // Composite keys keep both links inside the organization.
    foreignKey({
      name: "delivery_accessorials_source_fk",
      columns: [table.organizationId, table.sourceAccessorialId],
      foreignColumns: [table.organizationId, table.id],
    }).onDelete("no action"),
    foreignKey({
      name: "delivery_accessorials_carrier_fk",
      columns: [table.organizationId, table.carrierId],
      foreignColumns: [carriers.organizationId, carriers.id],
    }).onDelete("no action"),
    index("delivery_accessorials_carrier_idx")
      .on(table.organizationId, table.carrierId)
      .where(sql`${table.carrierId} IS NOT NULL`),
    uniqueIndex("delivery_accessorials_source_uidx").on(
      table.sourceAccessorialId
    ),
    check(
      "delivery_accessorials_party_check",
      sql`(${table.party} = 'receivable' AND ${table.carrierId} IS NULL AND ${table.sourceAccessorialId} IS NULL) OR (${table.party} = 'payable' AND ${table.kind} = 'detention' AND ${table.carrierId} IS NOT NULL)`
    ),
    // Compared as text: the migration adding `paid` cannot use the new enum value in the same transaction.
    check(
      "delivery_accessorials_settlement_status_check",
      sql`(${table.status}::text <> 'billed' OR ${table.party} = 'receivable') AND (${table.status}::text <> 'paid' OR ${table.party} = 'payable')`
    ),
    uniqueIndex("delivery_accessorials_receipt_file_uidx").on(
      table.receiptFileId
    ),
    check(
      "delivery_accessorials_detention_fields_check",
      sql`${table.kind} <> 'detention' OR (${table.minutes} IS NOT NULL AND ${table.rateCents} IS NOT NULL AND ${table.freeMinutes} IS NOT NULL AND ${table.roundingMinutes} IS NOT NULL AND ${table.ruleSource} IS NOT NULL AND ${table.waitStartedAt} IS NOT NULL AND ${table.waitEndedAt} IS NOT NULL)`
    ),
    check(
      "delivery_accessorials_lumper_fields_check",
      sql`${table.kind} <> 'lumper' OR ${table.receiptFileId} IS NOT NULL`
    ),
    check(
      "delivery_accessorials_amounts_check",
      sql`${table.amountCents} >= 0 AND (${table.minutes} IS NULL OR ${table.minutes} >= 0)`
    ),
    check(
      "delivery_accessorials_currency_check",
      sql`${table.currency} ~ '^[A-Z]{3}$'`
    ),
    check(
      "delivery_accessorials_decision_check",
      sql`(${table.status} = 'pending') = (${table.decidedAt} IS NULL)`
    ),
    check(
      "delivery_accessorials_adjustment_check",
      sql`(${table.adjustedAt} IS NULL) = (${table.adjustedBy} IS NULL)`
    ),
  ]
);

export type OrganizationAccessorialSettings =
  typeof organizationAccessorialSettings.$inferSelect;

export type DeliveryAccessorial = typeof deliveryAccessorials.$inferSelect;

export type DeliveryAccessorialInsert =
  typeof deliveryAccessorials.$inferInsert;
