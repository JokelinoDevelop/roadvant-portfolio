import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { organizations, users } from "./auth.table";

export const customers = pgTable(
  "customers",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text().notNull(),
    email: text(),
    phone: text(),
    notes: text(),
    /** Overrides the organization's detention free time for this customer. */
    detentionFreeMinutes: integer("detention_free_minutes"),
    /** Overrides the organization's hourly detention rate for this customer. */
    detentionRateCents: integer("detention_rate_cents"),
    /** Where invoices go, as the multi-line block printed on them. */
    billingAddress: text("billing_address"),
    /** Net payment terms in days; null when not agreed. */
    paymentTermsDays: integer("payment_terms_days"),
    /** Credit extended to the customer in minor units of `creditLimitCurrency`. */
    creditLimitCents: integer("credit_limit_cents"),
    creditLimitCurrency: text("credit_limit_currency"),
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
    unique("customers_organization_id_unique").on(
      table.organizationId,
      table.id
    ),
    check(
      "customers_name_nonblank_check",
      sql`length(btrim(${table.name})) > 0`
    ),
    index("customers_organization_name_idx").on(
      table.organizationId,
      table.name
    ),
    index("customers_created_by_idx").on(table.createdBy),
    check(
      "customers_detention_override_check",
      sql`(${table.detentionFreeMinutes} IS NULL OR ${table.detentionFreeMinutes} >= 0) AND (${table.detentionRateCents} IS NULL OR ${table.detentionRateCents} >= 0)`
    ),
    check(
      "customers_payment_terms_days_check",
      sql`${table.paymentTermsDays} IS NULL OR ${table.paymentTermsDays} BETWEEN 0 AND 365`
    ),
    check(
      "customers_credit_limit_check",
      sql`(${table.creditLimitCents} IS NULL) = (${table.creditLimitCurrency} IS NULL) AND (${table.creditLimitCents} IS NULL OR ${table.creditLimitCents} >= 0) AND (${table.creditLimitCurrency} IS NULL OR ${table.creditLimitCurrency} ~ '^[A-Z]{3}$')`
    ),
  ]
);

export type Customer = typeof customers.$inferSelect;

export type CustomerInsert = typeof customers.$inferInsert;
