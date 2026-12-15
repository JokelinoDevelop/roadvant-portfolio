import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import {
  deliveries,
  deliveryDocuments,
  driverRequests,
} from "@/core/database/schemas";
import { ObjectStorage } from "@/core/storage/object-storage";
import {
  ABANDONED_DOCUMENT_AGE_MS,
  DELETED_DOCUMENT_RETENTION_MS,
  DocumentCleanupService,
} from "@/deliveries/documents/cleanup/document-cleanup.service";
import { DeliveryDocumentsRepository } from "@/deliveries/documents/delivery-documents.repository";

import { FakeObjectStorage } from "../../../helpers/fake-object-storage";
import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import { createTrackingAssignment } from "../tracking/tracking.fixtures";

type Assignment = Awaited<ReturnType<typeof createTrackingAssignment>>;

const NOW = new Date("2026-11-11T12:00:00Z");

async function insertDocument(
  assignment: Assignment,
  overrides: Partial<typeof deliveryDocuments.$inferInsert> = {}
) {
  const id = randomUUID();

  const [document] = await db
    .insert(deliveryDocuments)
    .values({
      id,
      organizationId: assignment.organizationId,
      deliveryId: assignment.deliveryId,
      kind: "bill_of_lading",
      displayName: `${id}.pdf`,
      contentType: "application/pdf",
      byteSize: 2048,
      storageKey: `delivery-documents/${id}`,
      uploadedBy: assignment.driverId,
      ...overrides,
    })
    .returning();

  if (!document) {
    throw new Error("Document fixture was not created");
  }

  return document;
}

function uploaded(uploadedAt = NOW) {
  return { status: "uploaded" as const, uploadedAt };
}

function deleted(assignment: Assignment, deletedAt: Date) {
  return { ...uploaded(), deletedAt, deletedBy: assignment.driverId };
}

describe("delivery documents (integration)", () => {
  let moduleRef: TestingModule;
  let repository: DeliveryDocumentsRepository;
  let cleanup: DocumentCleanupService;
  const storage = new FakeObjectStorage();

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveryDocumentsRepository,
      DocumentCleanupService,
      { provide: ObjectStorage, useValue: storage },
    ]);

    repository = moduleRef.get(DeliveryDocumentsRepository);
    cleanup = moduleRef.get(DocumentCleanupService);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    storage.clear();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  describe("repository", () => {
    it("lists only uploaded, undeleted documents, newest first, and only shared ones for drivers", async () => {
      const assignment = await createTrackingAssignment();
      const other = await createTrackingAssignment();

      const older = await insertDocument(assignment, {
        ...uploaded(new Date("2026-11-10T08:00:00Z")),
        visibleToDriver: true,
      });

      const newer = await insertDocument(assignment, uploaded());
      await insertDocument(assignment);
      await insertDocument(assignment, deleted(assignment, NOW));
      await insertDocument(other, { ...uploaded(), visibleToDriver: true });

      const all = await repository.listUploaded(assignment.deliveryId, {
        driverVisibleOnly: false,
      });

      expect(all.map((document) => document.id)).toEqual([newer.id, older.id]);

      expect(all[0]).not.toHaveProperty("storageKey");

      const shared = await repository.listUploaded(assignment.deliveryId, {
        driverVisibleOnly: true,
      });

      expect(shared.map((document) => document.id)).toEqual([older.id]);
    });

    it("counts uploaded documents and pending uploads with a live link toward the cap", async () => {
      const assignment = await createTrackingAssignment();
      const linkIssuedAfter = new Date(NOW.getTime() - 15 * 60_000);

      await insertDocument(assignment, { createdAt: NOW });

      await insertDocument(assignment, {
        createdAt: new Date(linkIssuedAfter.getTime() - 60_000),
      });

      await insertDocument(assignment, uploaded());
      await insertDocument(assignment, deleted(assignment, NOW));

      await expect(
        repository.countActiveDocuments(assignment.deliveryId, linkIssuedAfter)
      ).resolves.toBe(2);
    });

    it("finds a driver's assignment only while accepted by them on an active or completed delivery", async () => {
      const assignment = await createTrackingAssignment();
      const stranger = await createTrackingAssignment();

      await expect(
        repository.findDriverAssignment(
          assignment.requestId,
          assignment.driverId
        )
      ).resolves.toEqual({ deliveryId: assignment.deliveryId });

      await expect(
        repository.findDriverAssignment(assignment.requestId, stranger.driverId)
      ).resolves.toBeUndefined();

      await db
        .update(deliveries)
        .set({ status: "completed" })
        .where(eq(deliveries.id, assignment.deliveryId));

      await expect(
        repository.findDriverAssignment(
          assignment.requestId,
          assignment.driverId
        )
      ).resolves.toBeDefined();

      await db
        .update(driverRequests)
        .set({ state: "revoked", revokedAt: NOW })
        .where(eq(driverRequests.id, assignment.requestId));

      await expect(
        repository.findDriverAssignment(
          assignment.requestId,
          assignment.driverId
        )
      ).resolves.toBeUndefined();
    });

    it("rejects a document pointing at another organization's delivery", async () => {
      const assignment = await createTrackingAssignment();
      const other = await createTrackingAssignment();

      await expect(
        insertDocument(assignment, { organizationId: other.organizationId })
      ).rejects.toThrow();
    });
  });

  describe("cleanup", () => {
    it("purges abandoned uploads and deleted documents past retention with their objects", async () => {
      const assignment = await createTrackingAssignment();

      const justBefore = (ageMs: number) =>
        new Date(NOW.getTime() - ageMs - 60_000);

      const justAfter = (ageMs: number) =>
        new Date(NOW.getTime() - ageMs + 60_000);

      const abandoned = await insertDocument(assignment, {
        createdAt: justBefore(ABANDONED_DOCUMENT_AGE_MS),
      });

      const inProgress = await insertDocument(assignment, {
        createdAt: justAfter(ABANDONED_DOCUMENT_AGE_MS),
      });

      const expired = await insertDocument(
        assignment,
        deleted(assignment, justBefore(DELETED_DOCUMENT_RETENTION_MS))
      );

      const recentlyDeleted = await insertDocument(
        assignment,
        deleted(assignment, justAfter(DELETED_DOCUMENT_RETENTION_MS))
      );

      const kept = await insertDocument(assignment, {
        ...uploaded(),
        createdAt: new Date("2025-01-01T00:00:00Z"),
      });

      for (const document of [
        abandoned,
        inProgress,
        expired,
        recentlyDeleted,
        kept,
      ]) {
        storage.put(document.storageKey, {
          byteSize: document.byteSize,
          contentType: document.contentType,
        });
      }

      await expect(cleanup.purgeBatch(NOW)).resolves.toBe(2);

      const remaining = await db
        .select({ id: deliveryDocuments.id })
        .from(deliveryDocuments);

      expect(remaining.map((row) => row.id).toSorted()).toEqual(
        [inProgress.id, recentlyDeleted.id, kept.id].toSorted()
      );

      expect([...storage.objects.keys()].toSorted()).toEqual(
        [
          inProgress.storageKey,
          recentlyDeleted.storageKey,
          kept.storageKey,
        ].toSorted()
      );
    });

    it("keeps rows when storage fails, so the next run retries both", async () => {
      const assignment = await createTrackingAssignment();

      await insertDocument(assignment, {
        createdAt: new Date(NOW.getTime() - ABANDONED_DOCUMENT_AGE_MS * 2),
      });

      storage.failDeletes = true;

      await expect(cleanup.purgeBatch(NOW)).rejects.toThrow(
        "Storage unavailable"
      );

      await expect(db.select().from(deliveryDocuments)).resolves.toHaveLength(
        1
      );
    });
  });
});
