import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import {
  deliveryAccessorials,
  deliveryStops,
  organizationAccessorialSettings,
  stopProofFiles,
} from "@/core/database/schemas";
import { ObjectStorage } from "@/core/storage/object-storage";

import { FakeObjectStorage } from "../../../helpers/fake-object-storage";
import { db } from "../../../helpers/test-database";
import { createE2eApp } from "../../helpers/app-harness";
import { createTrackingHarness } from "../tracking/tracking-harness";

/** Loosely typed so tests can also send invalid charges. */
type FinalizeBody = {
  lumper?: { amountCents: number; paymentNote?: string | null };
};

describe("lumper receipt (e2e)", () => {
  const storage = new FakeObjectStorage();
  let app: INestApplication;
  let h: Awaited<ReturnType<typeof createTrackingHarness>>;
  let stopId: string;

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
        type: "dropoff",
        timeZone: "UTC",
      })
      .returning();

    if (!stop) {
      throw new Error("Missing stop fixture");
    }

    stopId = stop.id;
  });

  afterAll(async () => {
    await app.close();
  });

  async function uploadReceipt(fileId: string) {
    await request(app.getHttpServer())
      .post(
        `/api/v1/driver/deliveries/${h.assignment.requestId}/stops/${stopId}/proof-files`
      )
      .set("Cookie", h.owner.cookie)
      .send({
        fileId,
        kind: "lumper_receipt",
        contentType: "image/jpeg",
        byteSize: 2048,
      })
      .expect(200);

    const [file] = await db
      .select({ objectKey: stopProofFiles.objectKey })
      .from(stopProofFiles)
      .where(eq(stopProofFiles.id, fileId));

    storage.put(file?.objectKey ?? "", {
      byteSize: 2048,
      contentType: "image/jpeg",
    });
  }

  function finalize(fileId: string, body: FinalizeBody) {
    return request(app.getHttpServer())
      .post(
        `/api/v1/driver/deliveries/${h.assignment.requestId}/proof-files/${fileId}/finalize`
      )
      .set("Cookie", h.owner.cookie)
      .send(body);
  }

  function lumperRows() {
    return db
      .select()
      .from(deliveryAccessorials)
      .where(eq(deliveryAccessorials.deliveryId, h.assignment.deliveryId));
  }

  it("records one pending lumper charge in the organization's currency when the receipt is finalized", async () => {
    await db.insert(organizationAccessorialSettings).values({
      organizationId: h.assignment.organizationId,
      currency: "CAD",
      updatedBy: h.owner.id,
    });

    const fileId = randomUUID();
    await uploadReceipt(fileId);

    const lumper = { amountCents: 18_500, paymentNote: "Comcheck 4471" };

    await finalize(fileId, { lumper }).expect(200, {
      fileId,
      status: "uploaded",
    });

    // A retried finalize changes nothing.
    await finalize(fileId, { lumper }).expect(200);

    await expect(lumperRows()).resolves.toEqual([
      expect.objectContaining({
        stopId,
        kind: "lumper",
        status: "pending",
        amountCents: 18_500,
        currency: "CAD",
        paymentNote: "Comcheck 4471",
        receiptFileId: fileId,
        reportedBy: h.owner.id,
        minutes: null,
      }),
    ]);
  });

  it("refuses to finalize a receipt without its amount and keeps it pending", async () => {
    const fileId = randomUUID();
    await uploadReceipt(fileId);

    await finalize(fileId, {}).expect(400);
    await finalize(fileId, { lumper: { amountCents: 0 } }).expect(400);

    const [file] = await db
      .select({ status: stopProofFiles.status })
      .from(stopProofFiles)
      .where(eq(stopProofFiles.id, fileId));

    expect(file).toEqual({ status: "pending" });
    await expect(lumperRows()).resolves.toEqual([]);
  });
});
