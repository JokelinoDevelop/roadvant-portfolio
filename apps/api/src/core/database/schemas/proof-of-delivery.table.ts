import {
  MAX_PROOF_FILE_BYTES,
  PROOF_FILE_KINDS,
  PROOF_OUTCOMES,
} from "@roadvant/shared/proof-of-delivery";
import { sql } from "drizzle-orm";
import {
  check,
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
import { deliveries, deliveryStops, driverRequests } from "./delivery.table";

export const proofOutcome = pgEnum("proof_outcome", PROOF_OUTCOMES);

export const proofFileKind = pgEnum("proof_file_kind", PROOF_FILE_KINDS);

/**
 * `pending` from the moment an upload link is issued until the API has seen
 * the object in storage; `uploaded` after that. Pending rows older than a day
 * are abandoned uploads and are deleted with their objects.
 */
export const proofFileStatus = pgEnum("proof_file_status", [
  "pending",
  "uploaded",
]);

/** The driver's account of one stop; at most one per stop, last write wins. */
export const stopProofs = pgTable(
  "stop_proofs",
  {
    stopId: uuid("stop_id")
      .primaryKey()
      .references(() => deliveryStops.id, { onDelete: "cascade" }),
    deliveryId: uuid("delivery_id")
      .notNull()
      .references(() => deliveries.id, { onDelete: "cascade" }),
    /** The assignment the proof was captured under. */
    requestId: uuid("request_id")
      .notNull()
      .references(() => driverRequests.id, { onDelete: "cascade" }),
    outcome: proofOutcome().notNull(),
    receiverName: text("receiver_name"),
    sealNumber: text("seal_number"),
    note: text(),
    capturedBy: uuid("captured_by")
      .notNull()
      .references(() => users.id),
    /** Device time of capture; the phone may save it long before it has signal. */
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("stop_proofs_delivery_idx").on(table.deliveryId),
    check(
      "stop_proofs_exception_note_check",
      sql`${table.outcome} = 'clean' OR ${table.note} IS NOT NULL`
    ),
  ]
);

/** Photos and signatures attached to a stop's proof, stored in object storage. */
export const stopProofFiles = pgTable(
  "stop_proof_files",
  {
    // The phone generates and persists this id before asking for an upload
    // link, so a retried request reuses the same row instead of a new one.
    id: uuid().primaryKey(),
    stopId: uuid("stop_id")
      .notNull()
      .references(() => deliveryStops.id, { onDelete: "cascade" }),
    deliveryId: uuid("delivery_id")
      .notNull()
      .references(() => deliveries.id, { onDelete: "cascade" }),
    requestId: uuid("request_id")
      .notNull()
      .references(() => driverRequests.id, { onDelete: "cascade" }),
    kind: proofFileKind().notNull(),
    contentType: text("content_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    objectKey: text("object_key").notNull(),
    status: proofFileStatus().default("pending").notNull(),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("stop_proof_files_object_key_uidx").on(table.objectKey),
    index("stop_proof_files_stop_idx").on(table.stopId),
    index("stop_proof_files_delivery_idx").on(table.deliveryId),
    index("stop_proof_files_pending_created_idx")
      .on(table.createdAt)
      .where(sql`${table.status} = 'pending'`),
    check(
      "stop_proof_files_byte_size_check",
      sql`${table.byteSize} > 0 AND ${table.byteSize} <= ${sql.raw(String(MAX_PROOF_FILE_BYTES))}`
    ),
    check(
      "stop_proof_files_uploaded_at_check",
      sql`(${table.status} = 'uploaded') = (${table.uploadedAt} IS NOT NULL)`
    ),
  ]
);

export type StopProof = typeof stopProofs.$inferSelect;

export type StopProofFile = typeof stopProofFiles.$inferSelect;
