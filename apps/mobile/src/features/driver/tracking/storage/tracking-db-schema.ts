import { PROOF_FILE_KINDS } from "@roadvant/shared/proof-of-delivery";
import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/** Reasons this phone sends to the server with its stop command. */
export const sentStopReasons = [
  "driver_stop",
  "startup_failure",
  "authentication_loss",
  "permission_loss",
  "collection_failure",
] as const;

/**
 * `remote_closure`: the server closed the session first (broker action, completion,
 * another installation's recovery). The phone learned it and has nothing to send.
 */
export const localStopReasons = [...sentStopReasons, "remote_closure"] as const;

/**
 * - `storage_failure` / `native_failure`: collection broke on this phone.
 * - `stop_refused`: the server permanently refused the local stop; the session
 *   was reconciled through its current server state instead.
 */
export const trackingWarnings = [
  "storage_failure",
  "native_failure",
  "stop_refused",
] as const;

/** Device-wide values such as the installation ID. */
export const trackingMetadata = sqliteTable("tracking_metadata", {
  key: text().primaryKey(),
  value: text().notNull(),
});

/** Locally retained sessions; times are epoch milliseconds from the device clock. */
export const trackingSessions = sqliteTable(
  "tracking_sessions",
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    installationId: text().notNull(),
    requestId: text().notNull(),
    clientStartedAt: integer().notNull(),
    serverStartedAt: integer(),
    collecting: integer({ mode: "boolean" }).notNull().default(false),
    nextSequence: integer().notNull().default(0),
    lastCapturedAt: integer(),
    stoppedAt: integer(),
    stopCommandId: text(),
    stopReason: text({ enum: localStopReasons }),
    stopAcknowledged: integer({ mode: "boolean" }).notNull().default(false),
    warning: text({ enum: trackingWarnings }),
    // Points the server permanently refused; they are deleted locally but never silently.
    rejectedPoints: integer().notNull().default(0),
  },
  (table) => [
    // Location callbacks write to the device's one open session, whichever account owns it.
    uniqueIndex("tracking_one_open_session")
      .on(sql`(1)`)
      .where(sql`${table.stoppedAt} IS NULL`),
    // An account's pending stop must reach the server before it starts again.
    uniqueIndex("tracking_one_unresolved_session_per_account")
      .on(table.accountId)
      .where(sql`${table.stopAcknowledged} = 0`),
  ]
);

export const trackingPoints = sqliteTable(
  "tracking_points",
  {
    sessionId: text()
      .notNull()
      .references(() => trackingSessions.id),
    sequence: integer().notNull(),
    clientCapturedAt: integer().notNull(),
    latitude: real().notNull(),
    longitude: real().notNull(),
    accuracy: real(),
  },
  (table) => [primaryKey({ columns: [table.sessionId, table.sequence] })]
);

export const driverProgressActions = [
  "arrival",
  "departure",
  "complete",
  "cancel",
] as const;

/**
 * Command identities for driver progress requests whose outcome is not yet
 * known. A retry reuses the stored identity, so the server replays the original
 * command instead of recording it twice.
 */
export const progressCommands = sqliteTable(
  "progress_commands",
  {
    accountId: text().notNull(),
    requestId: text().notNull(),
    action: text({ enum: driverProgressActions }).notNull(),
    // Empty for delivery-level actions so the key stays non-null.
    stopId: text().notNull().default(""),
    commandId: text().notNull(),
    createdAt: integer().notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.accountId, table.requestId, table.action, table.stopId],
    }),
  ]
);

/**
 * - `pending`: waiting for its first attempt.
 * - `uploading`: an attempt is running (reset to `pending` if the app died mid-way).
 * - `failed`: the last attempt failed; retried at `nextAttemptAt`.
 * - `uploaded`: the server confirmed it; the local photo has been deleted.
 * - `rejected`: the server refused it for good (driver released, stop removed).
 */
export const proofUploadStatuses = [
  "pending",
  "uploading",
  "failed",
  "uploaded",
  "rejected",
] as const;

/** A photo or signature file, or the stop's proof record (outcome, receiver, ...). */
export const proofUploadItems = ["file", "record"] as const;

/**
 * Proof of delivery waiting to reach the server. Captures are saved on the
 * phone first and uploaded from here with retry, so a driver without signal
 * can finish a stop and the proof follows once connected, across restarts.
 */
export const proofUploads = sqliteTable(
  "proof_uploads",
  {
    // A file's id is also its server id, so retries reuse the same server row.
    id: text().primaryKey(),
    accountId: text().notNull(),
    requestId: text().notNull(),
    stopId: text().notNull(),
    item: text({ enum: proofUploadItems }).notNull(),
    fileKind: text({ enum: PROOF_FILE_KINDS }),
    localUri: text(),
    byteSize: integer(),
    /**
     * The proof record's JSON body for `record` items, or the charge of a
     * `lumper_receipt` file (amount and payment note) as JSON.
     */
    record: text(),
    status: text({ enum: proofUploadStatuses }).notNull().default("pending"),
    attempts: integer().notNull().default(0),
    nextAttemptAt: integer().notNull(),
    lastError: text(),
    createdAt: integer().notNull(),
    updatedAt: integer().notNull(),
  },
  (table) => [
    // One record per stop; saving again replaces it.
    uniqueIndex("proof_uploads_record_uidx")
      .on(table.accountId, table.requestId, table.stopId)
      .where(sql`${table.item} = 'record'`),
    index("proof_uploads_due_idx").on(
      table.accountId,
      table.status,
      table.nextAttemptAt
    ),
  ]
);
