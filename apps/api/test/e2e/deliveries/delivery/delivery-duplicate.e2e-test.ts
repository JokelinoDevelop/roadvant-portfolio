import { randomUUID } from "node:crypto";

import { asc, eq } from "drizzle-orm";
import request from "supertest";

import {
  deliveries,
  deliveryDocuments,
  deliveryStops,
  driverRequests,
  users,
} from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { signUpAsRegularUser } from "../../helpers/auth-helper";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";
import { createForeignDelivery } from "../documents/documents.fixtures";

const lived = new Date("2026-11-01T10:00:00Z");

describe("duplicate delivery (e2e)", () => {
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    harness = await createDeliveriesHarness();
  });

  beforeEach(async () => {
    await harness.reset();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  function duplicate(
    deliveryId: string,
    loadNumber: string,
    cookie = harness.brokerCookie
  ) {
    return request(harness.app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/duplicate`)
      .set("Cookie", cookie)
      .send({ loadNumber });
  }

  /** Gives the source a lived-through history that must not be copied. */
  async function completeWithHistory(deliveryId: string) {
    const [source] = await db
      .update(deliveries)
      .set({
        customerReference: "PO-77",
        carrierReference: "CARRIER-9",
        notes: "Call ahead",
        rateCents: 185_000,
        equipmentType: "reefer",
        weightLb: 40_000,
        status: "completed",
        completedAt: lived,
        drivingDistanceMeters: 120_000,
      })
      .where(eq(deliveries.id, deliveryId))
      .returning();

    await db
      .update(deliveryStops)
      .set({
        appointmentStart: lived,
        appointmentEnd: new Date("2026-11-01T12:00:00Z"),
        arrivedAt: lived,
        departedAt: lived,
        instructions: "Door 4",
        latitude: 41.99,
        longitude: 21.43,
        geocodeStatus: "resolved",
      })
      .where(eq(deliveryStops.deliveryId, deliveryId));

    await db.insert(deliveryStops).values({
      deliveryId,
      position: 9,
      type: "dropoff",
      locationName: "Removed stop",
      timeZone: "UTC",
      archivedAt: lived,
    });

    const [admin] = await db.select().from(users);

    await db.insert(driverRequests).values({
      deliveryId,
      email: "driver@duplicate.test",
      senderId: admin?.id ?? "",
      state: "accepted",
    });

    await db.insert(deliveryDocuments).values({
      organizationId: source?.organizationId ?? "",
      deliveryId,
      kind: "invoice",
      displayName: "Invoice.pdf",
      contentType: "application/pdf",
      byteSize: 100,
      storageKey: `delivery-documents/${randomUUID()}`,
      status: "uploaded",
      uploadedAt: lived,
      uploadedBy: admin?.id ?? "",
    });
  }

  it("starts a draft with the source's customer, references, load details and stop places only", async () => {
    const source = await harness.createDelivery("LOAD-1042");
    await completeWithHistory(source.id);

    const response = await duplicate(source.id, "  LOAD-1043  ").expect(201);
    const copyId: string = response.body.id;

    expect(response.body).toMatchObject({
      loadNumber: "LOAD-1043",
      status: "draft",
      customerReference: "PO-77",
      carrierReference: "CARRIER-9",
      notes: "Call ahead",
      rateCents: 185_000,
      currentRequest: null,
    });

    const [copy] = await db
      .select()
      .from(deliveries)
      .where(eq(deliveries.id, copyId));

    expect(copy).toMatchObject({
      equipmentType: "reefer",
      weightLb: 40_000,
      completedAt: null,
      drivingDistanceMeters: null,
    });

    const copiedStops = await db
      .select()
      .from(deliveryStops)
      .where(eq(deliveryStops.deliveryId, copyId))
      .orderBy(asc(deliveryStops.position));

    expect(copiedStops).toEqual([
      expect.objectContaining({
        position: 0,
        type: "pickup",
        locationName: "Origin",
        city: "Skopje",
        instructions: "Door 4",
        latitude: 41.99,
        longitude: 21.43,
        geocodeStatus: "resolved",
        appointmentStart: null,
        appointmentEnd: null,
        arrivedAt: null,
        departedAt: null,
      }),
      expect.objectContaining({
        position: 1,
        type: "dropoff",
        locationName: "Destination",
        appointmentStart: null,
        arrivedAt: null,
      }),
    ]);

    await expect(
      db
        .select()
        .from(driverRequests)
        .where(eq(driverRequests.deliveryId, copyId))
    ).resolves.toEqual([]);

    await expect(
      db
        .select()
        .from(deliveryDocuments)
        .where(eq(deliveryDocuments.deliveryId, copyId))
    ).resolves.toEqual([]);

    const activity = await request(harness.app.getHttpServer())
      .get(`/api/v1/deliveries/${copyId}/activity`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(activity.body.data).toEqual([
      expect.objectContaining({
        kind: "duplicated",
        sourceDeliveryId: source.id,
        sourceLoadNumber: "LOAD-1042",
      }),
    ]);
  });

  it("refuses a load number already used in the organization", async () => {
    const source = await harness.createDelivery("LOAD-DUP");

    await duplicate(source.id, "LOAD-DUP").expect(409);
  });

  it("hides another organization's delivery and requires membership", async () => {
    const [admin] = await db.select().from(users);
    const foreign = await createForeignDelivery(admin?.id ?? "");

    await duplicate(foreign.id, "LOAD-STOLEN").expect(404);

    const own = await harness.createDelivery("LOAD-OWN");

    const outsiderCookie = await signUpAsRegularUser(
      harness.app,
      `${randomUUID()}@outsider.test`
    );

    await duplicate(own.id, "LOAD-OUTSIDER", outsiderCookie).expect(403);
  });
});
