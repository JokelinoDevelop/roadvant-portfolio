import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import {
  deliveryStops,
  driverRequests,
  stopProofFiles,
} from "@/core/database/schemas";
import { ObjectStorage } from "@/core/storage/object-storage";

import { FakeObjectStorage } from "../../../helpers/fake-object-storage";
import { db } from "../../../helpers/test-database";
import { createTrackingAssignment } from "../../../integration/deliveries/tracking/tracking.fixtures";
import { createE2eApp } from "../../helpers/app-harness";
import { createTrackingHarness } from "../tracking/tracking-harness";

const uploadResponseSchema = z.object({
  fileId: z.uuid(),
  status: z.enum(["pending", "uploaded"]),
  upload: z.object({ url: z.string(), expiresAt: z.string() }).nullable(),
});

/** Loosely typed so tests can also send invalid uploads. */
type UploadBody = {
  fileId: string;
  kind: string;
  contentType: string;
  byteSize: number;
};

type ProofBody = {
  outcome: string;
  capturedAt: string;
  receiverName?: string;
  sealNumber?: string;
  note?: string;
};

const bolPhoto = (fileId = randomUUID()): UploadBody => ({
  fileId,
  kind: "bol_photo",
  contentType: "image/jpeg",
  byteSize: 2048,
});

async function objectKeyOf(fileId: string) {
  const [file] = await db
    .select({ objectKey: stopProofFiles.objectKey })
    .from(stopProofFiles)
    .where(eq(stopProofFiles.id, fileId));

  if (!file) {
    throw new Error("Missing file row");
  }

  return file.objectKey;
}

describe("driver proof of delivery (e2e)", () => {
  const storage = new FakeObjectStorage();
  let app: INestApplication;
  let h: Awaited<ReturnType<typeof createTrackingHarness>>;
  let stopId: string;
  let otherDeliveryStopId: string;

  beforeAll(async () => {
    app = await createE2eApp((builder) => {
      builder.overrideProvider(ObjectStorage).useValue(storage);
    });
  });

  beforeEach(async () => {
    storage.clear();
    h = await createTrackingHarness(app);

    const [stop] = await db
      .insert(deliveryStops)
      .values({
        deliveryId: h.assignment.deliveryId,
        position: 0,
        type: "pickup",
        timeZone: "UTC",
      })
      .returning();

    // A second assignment for the same driver: its stops are not this request's.
    const other = await createTrackingAssignment(h.owner.id);

    const [otherStop] = await db
      .insert(deliveryStops)
      .values({
        deliveryId: other.deliveryId,
        position: 0,
        type: "pickup",
        timeZone: "UTC",
      })
      .returning();

    if (!stop || !otherStop) {
      throw new Error("Missing stop fixture");
    }

    stopId = stop.id;
    otherDeliveryStopId = otherStop.id;
  });

  afterAll(async () => {
    await app.close();
  });

  function requestUpload(
    body: UploadBody,
    cookie = h.owner.cookie,
    targetStopId = stopId
  ) {
    return request(app.getHttpServer())
      .post(
        `/api/v1/driver/deliveries/${h.assignment.requestId}/stops/${targetStopId}/proof-files`
      )
      .set("Cookie", cookie)
      .send(body);
  }

  function finalize(fileId: string, cookie = h.owner.cookie) {
    return request(app.getHttpServer())
      .post(
        `/api/v1/driver/deliveries/${h.assignment.requestId}/proof-files/${fileId}/finalize`
      )
      .set("Cookie", cookie);
  }

  function saveProof(body: ProofBody, cookie = h.owner.cookie) {
    return request(app.getHttpServer())
      .put(
        `/api/v1/driver/deliveries/${h.assignment.requestId}/stops/${stopId}/proof`
      )
      .set("Cookie", cookie)
      .send(body);
  }

  it("uploads, finalizes and replays a proof file idempotently", async () => {
    const upload = bolPhoto();

    const firstResponse = await requestUpload(upload).expect(200);
    const first = uploadResponseSchema.parse(firstResponse.body);

    expect(first).toMatchObject({ fileId: upload.fileId, status: "pending" });

    const key = await objectKeyOf(upload.fileId);

    expect(key).toBe(
      `proof-of-delivery/${h.assignment.organizationId}/${h.assignment.deliveryId}/${stopId}/${upload.fileId}.jpg`
    );

    // A lost response is retried with the same id: same row, fresh link.
    await requestUpload(upload)
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({ status: "pending" });
      });

    storage.put(key, { byteSize: 2048, contentType: "image/jpeg" });

    await finalize(upload.fileId)
      .expect(200)
      .expect({ fileId: upload.fileId, status: "uploaded" });

    await finalize(upload.fileId).expect(200);

    await requestUpload(upload)
      .expect(200)
      .expect({ fileId: upload.fileId, status: "uploaded", upload: null });

    const rows = await db.select().from(stopProofFiles);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "uploaded" });
  });

  it("rejects finalizing a missing or mismatched object", async () => {
    const upload = bolPhoto();
    await requestUpload(upload).expect(200);
    const key = await objectKeyOf(upload.fileId);

    await finalize(upload.fileId).expect(409).expect({
      statusCode: 409,
      error: "Conflict",
      message: "The file has not been uploaded yet",
    });

    storage.put(key, { byteSize: 999, contentType: "image/jpeg" });

    await finalize(upload.fileId).expect(409).expect({
      statusCode: 409,
      error: "Conflict",
      message: "The uploaded file does not match the declared size or type",
    });

    // The mismatched object is discarded and the row waits for a new upload.
    expect(storage.objects.has(key)).toBe(false);

    storage.put(key, { byteSize: 2048, contentType: "text/html" });
    await finalize(upload.fileId).expect(409);

    const [row] = await db.select().from(stopProofFiles);
    expect(row).toMatchObject({ status: "pending", uploadedAt: null });
  });

  it("does not let drivers upload to or finalize another driver's stops", async () => {
    const upload = bolPhoto();

    await requestUpload(upload, h.foreign.cookie).expect(404).expect({
      statusCode: 404,
      error: "Not Found",
      message: "Stop not found",
    });

    await requestUpload(bolPhoto(), h.owner.cookie, otherDeliveryStopId).expect(
      404
    );

    await saveProof(
      { outcome: "clean", capturedAt: new Date().toISOString() },
      h.foreign.cookie
    ).expect(404);

    await requestUpload(upload).expect(200);
    const key = await objectKeyOf(upload.fileId);
    storage.put(key, { byteSize: 2048, contentType: "image/jpeg" });

    await finalize(upload.fileId, h.foreign.cookie).expect(404);

    expect(await db.select().from(stopProofFiles)).toEqual([
      expect.objectContaining({ status: "pending" }),
    ]);
  });

  it("stops accepting proof once the driver is released", async () => {
    const upload = bolPhoto();
    await requestUpload(upload).expect(200);

    await db
      .update(driverRequests)
      .set({ state: "cancelled", cancelledAt: new Date() })
      .where(eq(driverRequests.id, h.assignment.requestId));

    await requestUpload(bolPhoto()).expect(409);

    storage.put(await objectKeyOf(upload.fileId), {
      byteSize: 2048,
      contentType: "image/jpeg",
    });

    await finalize(upload.fileId).expect(409);
  });

  it("validates uploads and proof records at the boundary", async () => {
    await requestUpload({ ...bolPhoto(), contentType: "image/png" }).expect(
      400
    );

    await requestUpload({
      ...bolPhoto(),
      byteSize: 10 * 1024 * 1024 + 1,
    }).expect(400);

    await requestUpload({ ...bolPhoto(), kind: "selfie" }).expect(400);

    const missingNote = await saveProof({
      outcome: "damaged",
      note: "   ",
      capturedAt: new Date().toISOString(),
    }).expect(400);

    expect(JSON.stringify(missingNote.body)).toContain("note");

    await saveProof({
      outcome: "clean",
      capturedAt: new Date(Date.now() + 60 * 60_000).toISOString(),
    }).expect(400);
  });

  it("saves and replaces the stop's proof record", async () => {
    const capturedAt = "2026-11-10T12:00:00.000Z";

    await saveProof({
      outcome: "short",
      note: "2 pallets short",
      sealNumber: " SEAL-77 ",
      receiverName: "",
      capturedAt,
    })
      .expect(200)
      .expect({
        stopId,
        outcome: "short",
        receiverName: null,
        sealNumber: "SEAL-77",
        note: "2 pallets short",
        capturedAt,
      });

    await saveProof({ outcome: "clean", capturedAt })
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({ outcome: "clean", note: null });
      });
  });
});
