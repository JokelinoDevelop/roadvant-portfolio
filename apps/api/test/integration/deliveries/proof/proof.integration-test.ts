import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import {
  deliveries,
  deliveryStops,
  driverRequests,
  stopProofFiles,
  stopProofs,
} from "@/core/database/schemas";
import { ObjectStorage } from "@/core/storage/object-storage";
import { DeliveryListRowsRepository } from "@/deliveries/delivery/delivery-list-rows.repository";
import { DeliveryListRepository } from "@/deliveries/delivery/delivery-list.repository";
import {
  ABANDONED_UPLOAD_AGE_MS,
  AbandonedUploadsService,
} from "@/deliveries/proof/cleanup/abandoned-uploads.service";
import { ProofRepository } from "@/deliveries/proof/proof.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { FakeObjectStorage } from "../../../helpers/fake-object-storage";
import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import { createTrackingAssignment } from "../tracking/tracking.fixtures";

/** A list reader with no chat read markers. */
const LIST_VIEWER_ID = randomUUID();

type Assignment = Awaited<ReturnType<typeof createTrackingAssignment>>;

async function addStops(
  deliveryId: string,
  types: ("pickup" | "dropoff")[]
): Promise<string[]> {
  const rows = await db
    .insert(deliveryStops)
    .values(
      types.map((type, position) => ({
        deliveryId,
        position,
        type,
        timeZone: "UTC",
      }))
    )
    .returning({ id: deliveryStops.id, position: deliveryStops.position });

  return rows.toSorted((a, b) => a.position - b.position).map((row) => row.id);
}

function insertFile(
  assignment: Assignment,
  stopId: string,
  overrides: Partial<typeof stopProofFiles.$inferInsert> = {}
) {
  const id = randomUUID();

  return db
    .insert(stopProofFiles)
    .values({
      id,
      stopId,
      deliveryId: assignment.deliveryId,
      requestId: assignment.requestId,
      kind: "bol_photo",
      contentType: "image/jpeg",
      byteSize: 1000,
      objectKey: `proof/${id}.jpg`,
      uploadedBy: assignment.driverId,
      ...overrides,
    })
    .returning()
    .then(([file]) => {
      if (!file) {
        throw new Error("Proof file fixture was not created");
      }

      return file;
    });
}

function uploaded() {
  return { status: "uploaded" as const, uploadedAt: new Date() };
}

describe("proof of delivery (integration)", () => {
  let moduleRef: TestingModule;
  let repository: ProofRepository;
  let cleanup: AbandonedUploadsService;
  let list: DeliveryListRepository;
  const storage = new FakeObjectStorage();

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      ProofRepository,
      AbandonedUploadsService,
      DeliveryListRepository,
      DeliveryListRowsRepository,
      { provide: ObjectStorage, useValue: storage },
    ]);

    repository = moduleRef.get(ProofRepository);
    cleanup = moduleRef.get(AbandonedUploadsService);
    list = moduleRef.get(DeliveryListRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    storage.clear();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  describe("repository", () => {
    it("finds only current stops of the assignment's own delivery", async () => {
      const assignment = await createTrackingAssignment();
      const other = await createTrackingAssignment();
      const [stopId] = await addStops(assignment.deliveryId, ["pickup"]);
      const [foreignStopId] = await addStops(other.deliveryId, ["pickup"]);

      await expect(
        repository.findAssignmentStop(assignment.requestId, stopId ?? "")
      ).resolves.toMatchObject({
        stop: { id: stopId },
        assignment: { state: "accepted", matchedUserId: assignment.driverId },
        delivery: { id: assignment.deliveryId, status: "active" },
      });

      await expect(
        repository.findAssignmentStop(assignment.requestId, foreignStopId ?? "")
      ).resolves.toBeUndefined();

      await db
        .update(deliveryStops)
        .set({ archivedAt: new Date() })
        .where(eq(deliveryStops.id, stopId ?? ""));

      await expect(
        repository.findAssignmentStop(assignment.requestId, stopId ?? "")
      ).resolves.toBeUndefined();
    });

    it("replaces the stop's proof on a later save", async () => {
      const assignment = await createTrackingAssignment();
      const [stopId = ""] = await addStops(assignment.deliveryId, ["dropoff"]);

      const base = {
        stopId,
        deliveryId: assignment.deliveryId,
        requestId: assignment.requestId,
        capturedBy: assignment.driverId,
        sealNumber: null,
      };

      await repository.upsertStopProof({
        ...base,
        outcome: "damaged",
        note: "Two crushed pallets",
        receiverName: null,
        capturedAt: new Date("2026-11-10T10:00:00Z"),
      });

      await repository.upsertStopProof({
        ...base,
        outcome: "clean",
        note: null,
        receiverName: "Dana",
        capturedAt: new Date("2026-11-10T11:00:00Z"),
      });

      await expect(
        repository.listStopProofs(assignment.deliveryId)
      ).resolves.toEqual([
        {
          stopId,
          outcome: "clean",
          receiverName: "Dana",
          sealNumber: null,
          note: null,
          capturedAt: new Date("2026-11-10T11:00:00Z"),
        },
      ]);
    });

    it("rejects a non-clean proof without a note at the database", async () => {
      const assignment = await createTrackingAssignment();
      const [stopId = ""] = await addStops(assignment.deliveryId, ["dropoff"]);

      await expect(
        db.insert(stopProofs).values({
          stopId,
          deliveryId: assignment.deliveryId,
          requestId: assignment.requestId,
          capturedBy: assignment.driverId,
          outcome: "refused",
          capturedAt: new Date(),
        })
      ).rejects.toThrow();
    });

    it("lists uploaded files only and caps on uploaded plus this assignment's pending files", async () => {
      const assignment = await createTrackingAssignment();
      const [stopId = ""] = await addStops(assignment.deliveryId, ["pickup"]);
      const done = await insertFile(assignment, stopId, uploaded());
      await insertFile(assignment, stopId);

      // An earlier, released driver's uploads: only the finished one counts.
      const [released] = await db
        .insert(driverRequests)
        .values({
          deliveryId: assignment.deliveryId,
          email: "released@proof.test",
          senderId: assignment.driverId,
          state: "cancelled",
          cancelledAt: new Date(),
        })
        .returning();

      const releasedAssignment = {
        ...assignment,
        requestId: released?.id ?? "",
      };

      await insertFile(releasedAssignment, stopId);

      const releasedDone = await insertFile(
        releasedAssignment,
        stopId,
        uploaded()
      );

      await expect(
        repository.countStopFiles(stopId, assignment.requestId)
      ).resolves.toBe(3);

      await expect(
        repository.listUploadedFiles(assignment.deliveryId)
      ).resolves.toEqual([
        expect.objectContaining({ id: done.id, uploadedAt: expect.any(Date) }),
        expect.objectContaining({ id: releasedDone.id }),
      ]);
    });

    it("marks a pending file uploaded exactly once", async () => {
      const assignment = await createTrackingAssignment();
      const [stopId = ""] = await addStops(assignment.deliveryId, ["pickup"]);
      const file = await insertFile(assignment, stopId);

      await expect(
        repository.markFileUploaded(file.id, new Date())
      ).resolves.toEqual({ id: file.id });

      await expect(
        repository.markFileUploaded(file.id, new Date())
      ).resolves.toBeUndefined();
    });
  });

  describe("abandoned upload cleanup", () => {
    it("deletes pending files older than a day with their objects and keeps the rest", async () => {
      const assignment = await createTrackingAssignment();
      const [stopId = ""] = await addStops(assignment.deliveryId, ["pickup"]);
      const now = new Date();
      const expired = new Date(now.getTime() - ABANDONED_UPLOAD_AGE_MS - 1000);

      const abandoned = await insertFile(assignment, stopId, {
        createdAt: expired,
      });

      const recent = await insertFile(assignment, stopId);

      const oldUploaded = await insertFile(assignment, stopId, {
        createdAt: expired,
        ...uploaded(),
      });

      for (const file of [abandoned, recent, oldUploaded]) {
        storage.put(file.objectKey, {
          byteSize: 1000,
          contentType: "image/jpeg",
        });
      }

      await expect(cleanup.deleteBatch(now)).resolves.toBe(1);

      const remaining = await db
        .select({ id: stopProofFiles.id })
        .from(stopProofFiles);

      expect(remaining.map((file) => file.id).toSorted()).toEqual(
        [recent.id, oldUploaded.id].toSorted()
      );

      expect([...storage.objects.keys()].toSorted()).toEqual(
        [recent.objectKey, oldUploaded.objectKey].toSorted()
      );

      await expect(cleanup.deleteBatch(now)).resolves.toBe(0);
    });

    it("keeps the rows when storage cannot delete their objects", async () => {
      const assignment = await createTrackingAssignment();
      const [stopId = ""] = await addStops(assignment.deliveryId, ["pickup"]);
      const now = new Date();

      const abandoned = await insertFile(assignment, stopId, {
        createdAt: new Date(now.getTime() - 2 * ABANDONED_UPLOAD_AGE_MS),
      });

      storage.failDeletes = true;

      await expect(cleanup.deleteBatch(now)).rejects.toThrow(
        "Storage unavailable"
      );

      const remaining = await db
        .select({ id: stopProofFiles.id })
        .from(stopProofFiles);

      expect(remaining).toEqual([{ id: abandoned.id }]);
    });
  });

  describe("missing proof of delivery, in To close out", () => {
    async function closeOutKinds(organizationId: string) {
      const page = await list.list(
        organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        {
          page: 1,
          pageSize: 50,
          sort: "desc",
          sortBy: "updatedAt",
          view: "closeout",
        }
      );

      return {
        count: page.closeOutCount,
        byDelivery: Object.fromEntries(
          page.data.map((row) => [
            row.id,
            row.attentionReasons.map((reason) => reason.kind),
          ])
        ),
      };
    }

    async function completedLoad(
      stops: ("pickup" | "dropoff")[] = ["pickup", "dropoff", "dropoff"]
    ) {
      const assignment = await createTrackingAssignment();
      const stopIds = await addStops(assignment.deliveryId, stops);

      await db
        .update(deliveries)
        .set({ status: "completed", completedAt: new Date() })
        .where(eq(deliveries.id, assignment.deliveryId));

      return { assignment, stopIds };
    }

    async function completeProof(assignment: Assignment, stopIds: string[]) {
      const [pickupId = "", , finalId = ""] = stopIds;
      await insertFile(assignment, pickupId, uploaded());
      await insertFile(assignment, finalId, uploaded());

      await db.insert(stopProofs).values({
        stopId: finalId,
        deliveryId: assignment.deliveryId,
        requestId: assignment.requestId,
        capturedBy: assignment.driverId,
        outcome: "clean",
        receiverName: "Dana",
        capturedAt: new Date(),
      });
    }

    it("flags a completed load until pickup BOL, final BOL and receiver are in", async () => {
      const { assignment, stopIds } = await completedLoad();

      await expect(closeOutKinds(assignment.organizationId)).resolves.toEqual({
        count: 1,
        byDelivery: { [assignment.deliveryId]: ["missing_proof_of_delivery"] },
      });

      await completeProof(assignment, stopIds);

      await expect(closeOutKinds(assignment.organizationId)).resolves.toEqual({
        count: 0,
        byDelivery: {},
      });
    });

    it.each([
      ["a pending final BOL photo", "pending-bol"],
      ["a blank receiver name", "blank-receiver"],
      ["a cargo photo instead of the pickup BOL", "cargo-photo"],
    ])("still flags %s", async (_label, gap) => {
      const { assignment, stopIds } = await completedLoad();
      const [pickupId = "", , finalId = ""] = stopIds;

      await insertFile(assignment, pickupId, {
        kind: gap === "cargo-photo" ? "cargo_photo" : "bol_photo",
        ...uploaded(),
      });

      await insertFile(
        assignment,
        finalId,
        gap === "pending-bol" ? {} : uploaded()
      );

      await db.insert(stopProofs).values({
        stopId: finalId,
        deliveryId: assignment.deliveryId,
        requestId: assignment.requestId,
        capturedBy: assignment.driverId,
        outcome: "clean",
        receiverName: gap === "blank-receiver" ? "  " : "Dana",
        capturedAt: new Date(),
      });

      const { byDelivery } = await closeOutKinds(assignment.organizationId);

      expect(byDelivery[assignment.deliveryId]).toEqual([
        "missing_proof_of_delivery",
      ]);
    });

    it("stops flagging loads completed more than 30 days ago", async () => {
      const { assignment } = await completedLoad();

      await db
        .update(deliveries)
        .set({ completedAt: new Date(Date.now() - 31 * 24 * 60 * 60_000) })
        .where(eq(deliveries.id, assignment.deliveryId));

      await expect(closeOutKinds(assignment.organizationId)).resolves.toEqual({
        count: 0,
        byDelivery: {},
      });
    });

    it("ignores open loads, intermediate drops and archived stops", async () => {
      const open = await createTrackingAssignment();
      await addStops(open.deliveryId, ["pickup", "dropoff"]);

      const { assignment, stopIds } = await completedLoad([
        "pickup",
        "dropoff",
        "dropoff",
        "pickup",
      ]);

      const [pickupId = "", , finalDropId = "", archivedPickupId = ""] =
        stopIds;

      // The plan's last stop was archived, so the second drop-off is final.
      await db
        .update(deliveryStops)
        .set({ archivedAt: new Date() })
        .where(eq(deliveryStops.id, archivedPickupId));

      await insertFile(assignment, pickupId, uploaded());
      await insertFile(assignment, finalDropId, uploaded());

      await db.insert(stopProofs).values({
        stopId: finalDropId,
        deliveryId: assignment.deliveryId,
        requestId: assignment.requestId,
        capturedBy: assignment.driverId,
        outcome: "clean",
        receiverName: "Dana",
        capturedAt: new Date(),
      });

      const openKinds = await closeOutKinds(open.organizationId);
      const completedKinds = await closeOutKinds(assignment.organizationId);

      expect(openKinds.byDelivery).toEqual({});
      expect(completedKinds.byDelivery).toEqual({});
    });
  });
});
