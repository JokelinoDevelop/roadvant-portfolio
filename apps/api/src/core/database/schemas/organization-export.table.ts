import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { organizations, users } from "./auth.table";

export const organizationExportStatus = pgEnum("organization_export_status", [
  "pending",
  "ready",
  "failed",
]);

/**
 * A ZIP of an organization's records as CSV files, built in the background
 * and kept in object storage until `expiresAt`. One may be pending at a time.
 */
export const organizationExports = pgTable(
  "organization_exports",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    requestedBy: uuid("requested_by")
      .notNull()
      .references(() => users.id),
    status: organizationExportStatus().default("pending").notNull(),
    storageKey: text("storage_key"),
    byteSize: integer("byte_size"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    /** When the file is deleted; set once it is ready. */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("organization_exports_one_pending_uidx")
      .on(table.organizationId)
      .where(sql`${table.status} = 'pending'`),
    index("organization_exports_organization_created_idx").on(
      table.organizationId,
      table.createdAt
    ),
    index("organization_exports_expires_idx")
      .on(table.expiresAt)
      .where(sql`${table.expiresAt} IS NOT NULL`),
  ]
);
