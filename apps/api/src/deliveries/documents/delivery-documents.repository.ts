import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  or,
} from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryDocuments,
  deliveryStops,
  driverRequests,
  stopProofFiles,
  users,
} from "@/core/database/schemas";

type NewDeliveryDocument = typeof deliveryDocuments.$inferInsert;

type DocumentChanges = Partial<
  Pick<NewDeliveryDocument, "displayName" | "kind" | "visibleToDriver">
>;

/** What lists and detail responses show; never the storage key. */
const DOCUMENT_COLUMNS = {
  id: deliveryDocuments.id,
  kind: deliveryDocuments.kind,
  displayName: deliveryDocuments.displayName,
  contentType: deliveryDocuments.contentType,
  byteSize: deliveryDocuments.byteSize,
  visibleToDriver: deliveryDocuments.visibleToDriver,
  uploadedAt: deliveryDocuments.uploadedAt,
  uploadedBy: { id: users.id, name: users.name },
};

/** Narrows a row to an uploaded document; pending ones have no upload time. */
function toUploadedView<Row extends { uploadedAt: Date | null }>({
  uploadedAt,
  ...document
}: Row) {
  return uploadedAt ? { ...document, uploadedAt } : undefined;
}

/** Every query of the delivery documents slice; it writes only that table. */
@Injectable()
export class DeliveryDocumentsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * The organization's delivery, locked so concurrent upload requests count
   * documents one at a time and the per-delivery cap holds.
   */
  async lockOrganizationDelivery(organizationId: string, deliveryId: string) {
    const [row] = await this.txHost.tx
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.id, deliveryId),
          eq(deliveries.organizationId, organizationId)
        )
      )
      // Serializes counting without blocking inserts that reference the
      // delivery (stops, activity, tracking), as FOR UPDATE would.
      .for("no key update")
      .limit(1);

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

  /**
   * Documents counting toward the per-delivery cap: uploaded ones, plus
   * pending uploads still within their link's lifetime. Abandoned uploads
   * stop counting once their link has expired, long before cleanup runs.
   */
  async countActiveDocuments(deliveryId: string, pendingSince: Date) {
    const [row] = await this.txHost.tx
      .select({ total: count() })
      .from(deliveryDocuments)
      .where(
        and(
          eq(deliveryDocuments.deliveryId, deliveryId),
          isNull(deliveryDocuments.deletedAt),
          or(
            eq(deliveryDocuments.status, "uploaded"),
            gt(deliveryDocuments.createdAt, pendingSince)
          )
        )
      );

    return row?.total ?? 0;
  }

  async insert(document: NewDeliveryDocument) {
    await this.txHost.tx.insert(deliveryDocuments).values(document);
  }

  /** A document of the organization's delivery that is not deleted, in any status. */
  async findActive(
    organizationId: string,
    deliveryId: string,
    documentId: string
  ) {
    const [row] = await this.txHost.tx
      .select()
      .from(deliveryDocuments)
      .where(
        and(
          eq(deliveryDocuments.id, documentId),
          eq(deliveryDocuments.deliveryId, deliveryId),
          eq(deliveryDocuments.organizationId, organizationId),
          isNull(deliveryDocuments.deletedAt)
        )
      )
      .limit(1);

    return row;
  }

  /** Marks a pending document uploaded; returns nothing when it was not pending. */
  async markUploaded(documentId: string, uploadedAt: Date) {
    const [row] = await this.txHost.tx
      .update(deliveryDocuments)
      .set({ status: "uploaded", uploadedAt })
      .where(
        and(
          eq(deliveryDocuments.id, documentId),
          eq(deliveryDocuments.status, "pending"),
          isNull(deliveryDocuments.deletedAt)
        )
      )
      .returning({ id: deliveryDocuments.id });

    return row;
  }

  /** Uploaded, not deleted documents of a delivery, newest first. */
  async listUploaded(
    deliveryId: string,
    options: { driverVisibleOnly: boolean }
  ) {
    const rows = await this.txHost.tx
      .select(DOCUMENT_COLUMNS)
      .from(deliveryDocuments)
      .innerJoin(users, eq(users.id, deliveryDocuments.uploadedBy))
      .where(
        and(
          eq(deliveryDocuments.deliveryId, deliveryId),
          eq(deliveryDocuments.status, "uploaded"),
          isNull(deliveryDocuments.deletedAt),
          options.driverVisibleOnly
            ? eq(deliveryDocuments.visibleToDriver, true)
            : undefined
        )
      )
      .orderBy(desc(deliveryDocuments.uploadedAt), desc(deliveryDocuments.id));

    return rows.flatMap((row) => toUploadedView(row) ?? []);
  }

  async update(documentId: string, changes: DocumentChanges) {
    await this.txHost.tx
      .update(deliveryDocuments)
      .set(changes)
      .where(eq(deliveryDocuments.id, documentId));
  }

  /** One uploaded document as lists show it; nothing while it is pending. */
  async findUploadedView(documentId: string) {
    const [row] = await this.txHost.tx
      .select(DOCUMENT_COLUMNS)
      .from(deliveryDocuments)
      .innerJoin(users, eq(users.id, deliveryDocuments.uploadedBy))
      .where(eq(deliveryDocuments.id, documentId))
      .limit(1);

    return row && toUploadedView(row);
  }

  /** Soft-deletes an uploaded document; returns nothing when it was already gone. */
  async softDelete(documentId: string, deletedBy: string, deletedAt: Date) {
    const [row] = await this.txHost.tx
      .update(deliveryDocuments)
      .set({ deletedAt, deletedBy })
      .where(
        and(
          eq(deliveryDocuments.id, documentId),
          eq(deliveryDocuments.status, "uploaded"),
          isNull(deliveryDocuments.deletedAt)
        )
      )
      .returning({ id: deliveryDocuments.id });

    return row;
  }

  /**
   * The driver's own accepted assignment, on a delivery they can still open:
   * the same rule as the driver's delivery detail.
   */
  async findDriverAssignment(requestId: string, driverId: string) {
    const [row] = await this.txHost.tx
      .select({ deliveryId: driverRequests.deliveryId })
      .from(driverRequests)
      .innerJoin(deliveries, eq(deliveries.id, driverRequests.deliveryId))
      .where(
        and(
          eq(driverRequests.id, requestId),
          eq(driverRequests.state, "accepted"),
          eq(driverRequests.matchedUserId, driverId),
          inArray(deliveries.status, ["active", "completed"])
        )
      )
      .limit(1);

    return row;
  }

  /** An uploaded document the driver may open on this delivery. */
  async findDriverVisible(deliveryId: string, documentId: string) {
    const [row] = await this.txHost.tx
      .select()
      .from(deliveryDocuments)
      .where(
        and(
          eq(deliveryDocuments.id, documentId),
          eq(deliveryDocuments.deliveryId, deliveryId),
          eq(deliveryDocuments.status, "uploaded"),
          eq(deliveryDocuments.visibleToDriver, true),
          isNull(deliveryDocuments.deletedAt)
        )
      )
      .limit(1);

    return row;
  }

  /**
   * Deletes up to `limit` purgeable rows: pending uploads created before
   * `abandonedBefore`, and documents deleted before `deletedBefore`. Rows a
   * concurrent finalize or cleanup holds are skipped. Returns their keys.
   */
  async deletePurgeable(
    cutoffs: { abandonedBefore: Date; deletedBefore: Date },
    limit: number
  ) {
    const abandoned = this.txHost.tx
      .select({ id: deliveryDocuments.id })
      .from(deliveryDocuments)
      .where(
        and(
          eq(deliveryDocuments.status, "pending"),
          lt(deliveryDocuments.createdAt, cutoffs.abandonedBefore)
        )
      )
      .orderBy(asc(deliveryDocuments.createdAt))
      .limit(limit)
      .for("update", { skipLocked: true });

    const expired = this.txHost.tx
      .select({ id: deliveryDocuments.id })
      .from(deliveryDocuments)
      .where(lt(deliveryDocuments.deletedAt, cutoffs.deletedBefore))
      .orderBy(asc(deliveryDocuments.deletedAt))
      .limit(limit)
      .for("update", { skipLocked: true });

    const [abandonedRows, expiredRows] = await Promise.all([
      abandoned,
      expired,
    ]);

    const ids = [...abandonedRows, ...expiredRows]
      .slice(0, limit)
      .map((row) => row.id);

    if (ids.length === 0) {
      return [];
    }

    return this.txHost.tx
      .delete(deliveryDocuments)
      .where(inArray(deliveryDocuments.id, ids))
      .returning({ storageKey: deliveryDocuments.storageKey });
  }

  /**
   * Everything a delivery's archive holds: its uploaded documents and the
   * driver's uploaded proof files, each with its stop, oldest first.
   */
  async listArchiveFiles(organizationId: string, deliveryId: string) {
    const [delivery] = await this.txHost.tx
      .select({ loadNumber: deliveries.loadNumber })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.id, deliveryId),
          eq(deliveries.organizationId, organizationId)
        )
      )
      .limit(1);

    if (!delivery) {
      return;
    }

    const [documents, proofFiles] = await Promise.all([
      this.txHost.tx
        .select({
          displayName: deliveryDocuments.displayName,
          storageKey: deliveryDocuments.storageKey,
        })
        .from(deliveryDocuments)
        .where(
          and(
            eq(deliveryDocuments.deliveryId, deliveryId),
            eq(deliveryDocuments.status, "uploaded"),
            isNull(deliveryDocuments.deletedAt)
          )
        )
        .orderBy(asc(deliveryDocuments.uploadedAt), asc(deliveryDocuments.id)),
      this.txHost.tx
        .select({
          kind: stopProofFiles.kind,
          objectKey: stopProofFiles.objectKey,
          stopPosition: deliveryStops.position,
          stopName: deliveryStops.locationName,
        })
        .from(stopProofFiles)
        .innerJoin(deliveryStops, eq(deliveryStops.id, stopProofFiles.stopId))
        .where(
          and(
            eq(stopProofFiles.deliveryId, deliveryId),
            eq(stopProofFiles.status, "uploaded")
          )
        )
        .orderBy(
          asc(deliveryStops.position),
          asc(stopProofFiles.uploadedAt),
          asc(stopProofFiles.id)
        ),
    ]);

    return { loadNumber: delivery.loadNumber, documents, proofFiles };
  }
}
