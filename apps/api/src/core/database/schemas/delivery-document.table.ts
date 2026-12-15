import {
  DELIVERY_DOCUMENT_KINDS,
  MAX_DELIVERY_DOCUMENT_BYTES,
} from "@roadvant/shared/delivery-documents";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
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

import { users } from "./auth.table";
import { deliveries } from "./delivery.table";

export const deliveryDocumentKind = pgEnum(
  "delivery_document_kind",
  DELIVERY_DOCUMENT_KINDS
);

/**
 * `pending` from the moment an upload link is issued until the API has seen
 * the object in storage; `uploaded` after that. Pending rows older than a day
 * are abandoned uploads and are deleted with their objects.
 */
export const deliveryDocumentStatus = pgEnum("delivery_document_status", [
  "pending",
  "uploaded",
]);

/**
 * Paperwork a broker attaches to a delivery: rate confirmations, bills of
 * lading, invoices and receipts. Deleting sets `deletedAt`; the row and its
 * object are purged after a retention period.
 */
export const deliveryDocuments = pgTable(
  "delivery_documents",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    deliveryId: uuid("delivery_id").notNull(),
    kind: deliveryDocumentKind().notNull(),
    displayName: text("display_name").notNull(),
    contentType: text("content_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    storageKey: text("storage_key").notNull(),
    status: deliveryDocumentStatus().default("pending").notNull(),
    visibleToDriver: boolean("visible_to_driver").default(false).notNull(),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: uuid("deleted_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    // A document can only point at a delivery of its own organization.
    foreignKey({
      name: "delivery_documents_organization_delivery_fk",
      columns: [table.organizationId, table.deliveryId],
      foreignColumns: [deliveries.organizationId, deliveries.id],
    }).onDelete("cascade"),
    uniqueIndex("delivery_documents_storage_key_uidx").on(table.storageKey),
    index("delivery_documents_delivery_idx")
      .on(table.deliveryId)
      .where(sql`${table.deletedAt} IS NULL`),
    index("delivery_documents_pending_created_idx")
      .on(table.createdAt)
      .where(sql`${table.status} = 'pending'`),
    index("delivery_documents_deleted_at_idx")
      .on(table.deletedAt)
      .where(sql`${table.deletedAt} IS NOT NULL`),
    check(
      "delivery_documents_byte_size_check",
      sql`${table.byteSize} > 0 AND ${table.byteSize} <= ${sql.raw(String(MAX_DELIVERY_DOCUMENT_BYTES))}`
    ),
    check(
      "delivery_documents_uploaded_at_check",
      sql`(${table.status} = 'uploaded') = (${table.uploadedAt} IS NOT NULL)`
    ),
    check(
      "delivery_documents_deleted_by_check",
      sql`(${table.deletedAt} IS NULL) = (${table.deletedBy} IS NULL)`
    ),
  ]
);

export type DeliveryDocument = typeof deliveryDocuments.$inferSelect;
