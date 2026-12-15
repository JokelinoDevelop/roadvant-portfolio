import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, count, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryStops,
  driverRequests,
  stopProofFiles,
  stopProofs,
} from "@/core/database/schemas";

const ASSIGNMENT_COLUMNS = {
  state: driverRequests.state,
  matchedUserId: driverRequests.matchedUserId,
};

const DELIVERY_COLUMNS = {
  id: deliveries.id,
  organizationId: deliveries.organizationId,
  loadNumber: deliveries.loadNumber,
  status: deliveries.status,
};

const PROOF_COLUMNS = {
  stopId: stopProofs.stopId,
  outcome: stopProofs.outcome,
  receiverName: stopProofs.receiverName,
  sealNumber: stopProofs.sealNumber,
  note: stopProofs.note,
  capturedAt: stopProofs.capturedAt,
};

type NewProofFile = typeof stopProofFiles.$inferInsert;
type NewStopProof = typeof stopProofs.$inferInsert;

/** Every query of the proof-of-delivery slice; it writes only the proof tables. */
@Injectable()
export class ProofRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** A current stop of the assignment's delivery, with the assignment and delivery. */
  async findAssignmentStop(requestId: string, stopId: string) {
    const [row] = await this.txHost.tx
      .select({
        assignment: ASSIGNMENT_COLUMNS,
        delivery: DELIVERY_COLUMNS,
        stop: {
          id: deliveryStops.id,
          locationName: deliveryStops.locationName,
          position: deliveryStops.position,
        },
      })
      .from(driverRequests)
      .innerJoin(deliveries, eq(deliveries.id, driverRequests.deliveryId))
      .innerJoin(
        deliveryStops,
        and(
          eq(deliveryStops.deliveryId, deliveries.id),
          eq(deliveryStops.id, stopId),
          isNull(deliveryStops.archivedAt)
        )
      )
      .where(eq(driverRequests.id, requestId))
      .limit(1);

    return row;
  }

  /** Serializes file creation per stop so the per-stop cap holds under concurrency. */
  async lockStop(stopId: string) {
    await this.txHost.tx
      .select({ id: deliveryStops.id })
      .from(deliveryStops)
      .where(eq(deliveryStops.id, stopId))
      .for("update");
  }

  /**
   * Files counting toward the stop's cap: every uploaded file, plus this
   * assignment's pending ones. Another driver's abandoned uploads do not
   * block the current driver.
   */
  async countStopFiles(stopId: string, requestId: string) {
    const [row] = await this.txHost.tx
      .select({ total: count() })
      .from(stopProofFiles)
      .where(
        and(
          eq(stopProofFiles.stopId, stopId),
          or(
            eq(stopProofFiles.status, "uploaded"),
            eq(stopProofFiles.requestId, requestId)
          )
        )
      );

    return row?.total ?? 0;
  }

  /** A file with the assignment and delivery it was uploaded under. */
  async findFile(fileId: string) {
    const [row] = await this.txHost.tx
      .select({
        file: stopProofFiles,
        assignment: ASSIGNMENT_COLUMNS,
        delivery: DELIVERY_COLUMNS,
      })
      .from(stopProofFiles)
      .innerJoin(
        driverRequests,
        eq(driverRequests.id, stopProofFiles.requestId)
      )
      .innerJoin(deliveries, eq(deliveries.id, stopProofFiles.deliveryId))
      .where(eq(stopProofFiles.id, fileId))
      .limit(1);

    return row;
  }

  async insertFile(file: NewProofFile) {
    await this.txHost.tx.insert(stopProofFiles).values(file);
  }

  /** Marks a pending file uploaded; returns nothing when it was not pending. */
  async markFileUploaded(fileId: string, uploadedAt: Date) {
    const [row] = await this.txHost.tx
      .update(stopProofFiles)
      .set({ status: "uploaded", uploadedAt })
      .where(
        and(eq(stopProofFiles.id, fileId), eq(stopProofFiles.status, "pending"))
      )
      .returning({ id: stopProofFiles.id });

    return row;
  }

  /** Creates or replaces the stop's proof record. */
  async upsertStopProof(proof: NewStopProof) {
    const [row] = await this.txHost.tx
      .insert(stopProofs)
      .values(proof)
      .onConflictDoUpdate({
        target: stopProofs.stopId,
        set: {
          requestId: proof.requestId,
          outcome: proof.outcome,
          receiverName: proof.receiverName,
          sealNumber: proof.sealNumber,
          note: proof.note,
          capturedBy: proof.capturedBy,
          capturedAt: proof.capturedAt,
        },
      })
      .returning(PROOF_COLUMNS);

    return row;
  }

  async findOrganizationDelivery(organizationId: string, deliveryId: string) {
    const [row] = await this.txHost.tx
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.id, deliveryId),
          eq(deliveries.organizationId, organizationId)
        )
      )
      .limit(1);

    return row;
  }

  /** Current stops in plan order. */
  listCurrentStops(deliveryId: string) {
    return this.txHost.tx
      .select({ id: deliveryStops.id, type: deliveryStops.type })
      .from(deliveryStops)
      .where(
        and(
          eq(deliveryStops.deliveryId, deliveryId),
          isNull(deliveryStops.archivedAt)
        )
      )
      .orderBy(asc(deliveryStops.position));
  }

  listStopProofs(deliveryId: string) {
    return this.txHost.tx
      .select(PROOF_COLUMNS)
      .from(stopProofs)
      .where(eq(stopProofs.deliveryId, deliveryId));
  }

  /** Uploaded files only; pending ones may never arrive. Oldest first. */
  listUploadedFiles(deliveryId: string) {
    return this.txHost.tx
      .select({
        id: stopProofFiles.id,
        stopId: stopProofFiles.stopId,
        kind: stopProofFiles.kind,
        byteSize: stopProofFiles.byteSize,
        objectKey: stopProofFiles.objectKey,
        // Set on every uploaded row (stop_proof_files_uploaded_at_check).
        uploadedAt: sql<Date>`${stopProofFiles.uploadedAt}`.mapWith(
          stopProofFiles.uploadedAt
        ),
      })
      .from(stopProofFiles)
      .where(
        and(
          eq(stopProofFiles.deliveryId, deliveryId),
          eq(stopProofFiles.status, "uploaded")
        )
      )
      .orderBy(asc(stopProofFiles.uploadedAt), asc(stopProofFiles.id));
  }

  /**
   * Deletes up to `limit` files still pending since before `cutoff` and
   * returns their object keys. Rows another transaction holds are skipped.
   */
  deleteAbandonedFiles(cutoff: Date, limit: number) {
    const abandoned = this.txHost.tx
      .select({ id: stopProofFiles.id })
      .from(stopProofFiles)
      .where(
        and(
          eq(stopProofFiles.status, "pending"),
          lt(stopProofFiles.createdAt, cutoff)
        )
      )
      .orderBy(asc(stopProofFiles.createdAt))
      .limit(limit)
      .for("update", { skipLocked: true });

    return this.txHost.tx
      .delete(stopProofFiles)
      .where(inArray(stopProofFiles.id, abandoned))
      .returning({ objectKey: stopProofFiles.objectKey });
  }
}
