import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { customers } from "./customer.table";

export const customerContactRole = pgEnum("customer_contact_role", [
  "shipping",
  "receiving",
  "billing",
  "other",
]);

/** People at a customer the broker deals with: shipping, receiving, billing. */
export const customerContacts = pgTable(
  "customer_contacts",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    name: text().notNull(),
    /** Lowercased, so one person has one entry per customer. */
    email: text().notNull(),
    phone: text(),
    role: customerContactRole().notNull(),
    notes: text(),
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
      name: "customer_contacts_organization_customer_fk",
      columns: [table.organizationId, table.customerId],
      foreignColumns: [customers.organizationId, customers.id],
    }).onDelete("cascade"),
    uniqueIndex("customer_contacts_customer_email_uidx").on(
      table.customerId,
      table.email
    ),
    check(
      "customer_contacts_name_nonblank_check",
      sql`length(btrim(${table.name})) > 0`
    ),
    check(
      "customer_contacts_email_lowercase_check",
      sql`${table.email} = lower(${table.email})`
    ),
  ]
);

export type CustomerContact = typeof customerContacts.$inferSelect;
