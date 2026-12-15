import { randomUUID } from "node:crypto";

import { asc, eq } from "drizzle-orm";
import request from "supertest";

import {
  customers,
  deliveries,
  deliveryStops,
  driverRequests,
  organizations,
  stopProofFiles,
  stopProofs,
  users,
} from "@/core/database/schemas";
import { ObjectStorage } from "@/core/storage/object-storage";

import { FakeObjectStorage } from "../../../helpers/fake-object-storage";
import { db } from "../../../helpers/test-database";
import { signUpAsRegularUser } from "../../helpers/auth-helper";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

async function stopsOf(deliveryId: string) {
  const rows = await db
    .select({ id: deliveryStops.id })
    .from(deliveryStops)
    .where(eq(deliveryStops.deliveryId, deliveryId))
    .orderBy(asc(deliveryStops.position));

  return rows.map((row) => row.id);
}

describe("broker proof of delivery (e2e)", () => {
  const storage = new FakeObjectStorage();
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    harness = await createDeliveriesHarness((builder) => {
      builder.overrideProvider(ObjectStorage).useValue(storage);
    });
  });

  beforeEach(async () => {
    storage.clear();
    await harness.reset();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  function getProof(deliveryId: string, cookie = harness.brokerCookie) {
    return request(harness.app.getHttpServer())
      .get(`/api/v1/deliveries/${deliveryId}/proof`)
      .set("Cookie", cookie);
  }

  /** Accepts the delivery for a fresh driver directly; assignment rules are covered elsewhere. */
  async function assignDriver(deliveryId: string) {
    const email = `${randomUUID()}@proof.test`;
    await signUpAsRegularUser(harness.app, email);

    const [driver] = await db
      .select()
      .from(users)
      .where(eq(users.email, email));

    const [delivery] = await db
      .select()
      .from(deliveries)
      .where(eq(deliveries.id, deliveryId));

    if (!driver || !delivery) {
      throw new Error("Missing assignment fixtures");
    }

    const [assignment] = await db
      .insert(driverRequests)
      .values({
        deliveryId,
        email,
        senderId: delivery.createdBy,
        matchedUserId: driver.id,
        acceptedBy: driver.id,
        acceptedAt: new Date(),
        state: "accepted",
      })
      .returning();

    if (!assignment) {
      throw new Error("Missing assignment fixture");
    }

    return { delivery, driverId: driver.id, requestId: assignment.id };
  }

  it("returns each stop's proof with signed file links and missing requirements", async () => {
    const created = await harness.createDelivery("POD-1");
    const { driverId, requestId } = await assignDriver(created.id);
    const [pickupId = "", dropId = ""] = await stopsOf(created.id);
    const fileId = randomUUID();

    await db.insert(stopProofFiles).values([
      {
        id: fileId,
        stopId: dropId,
        deliveryId: created.id,
        requestId,
        kind: "bol_photo",
        contentType: "image/jpeg",
        byteSize: 4096,
        objectKey: `proof/${fileId}.jpg`,
        status: "uploaded",
        uploadedAt: new Date("2026-11-10T12:05:00Z"),
        uploadedBy: driverId,
      },
      {
        // Pending uploads may never arrive and stay hidden.
        id: randomUUID(),
        stopId: pickupId,
        deliveryId: created.id,
        requestId,
        kind: "bol_photo",
        contentType: "image/jpeg",
        byteSize: 4096,
        objectKey: `proof/${randomUUID()}.jpg`,
        uploadedBy: driverId,
      },
    ]);

    await db.insert(stopProofs).values({
      stopId: dropId,
      deliveryId: created.id,
      requestId,
      outcome: "damaged",
      note: "Corner crushed",
      receiverName: "Dana Receiver",
      capturedBy: driverId,
      capturedAt: new Date("2026-11-10T12:00:00Z"),
    });

    const response = await getProof(created.id).expect(200);

    expect(response.body).toEqual({
      urlsExpireAt: expect.any(String),
      stops: [
        {
          stopId: pickupId,
          role: "pickup",
          missingRequirements: ["bol_photo"],
          proof: null,
          files: [],
        },
        {
          stopId: dropId,
          role: "final_dropoff",
          missingRequirements: [],
          proof: {
            outcome: "damaged",
            note: "Corner crushed",
            receiverName: "Dana Receiver",
            sealNumber: null,
            capturedAt: "2026-11-10T12:00:00.000Z",
          },
          files: [
            {
              id: fileId,
              kind: "bol_photo",
              byteSize: 4096,
              uploadedAt: "2026-11-10T12:05:00.000Z",
              url: `https://storage.test/download/proof/${fileId}.jpg`,
            },
          ],
        },
      ],
    });
  });

  it("hides proof of another organization's delivery", async () => {
    const own = await harness.createDelivery("POD-OWN");

    const [ownDelivery] = await db
      .select()
      .from(deliveries)
      .where(eq(deliveries.id, own.id));

    if (!ownDelivery) {
      throw new Error("Missing delivery fixture");
    }

    const [organization] = await db
      .insert(organizations)
      .values({ name: "Foreign POD Org", slug: "foreign-pod-org" })
      .returning();

    if (!organization) {
      throw new Error("Missing organization fixture");
    }

    const [customer] = await db
      .insert(customers)
      .values({
        name: "Foreign customer",
        organizationId: organization.id,
        createdBy: ownDelivery.createdBy,
      })
      .returning();

    if (!customer) {
      throw new Error("Missing customer fixture");
    }

    const [foreign] = await db
      .insert(deliveries)
      .values({
        organizationId: organization.id,
        customerId: customer.id,
        loadNumber: "POD-FOREIGN",
        createdBy: ownDelivery.createdBy,
        status: "completed",
      })
      .returning();

    if (!foreign) {
      throw new Error("Missing foreign delivery fixture");
    }

    await getProof(foreign.id).expect(404).expect({
      statusCode: 404,
      error: "Not Found",
      message: "Delivery not found",
    });

    await getProof("not-a-uuid").expect(400);
  });

  it("requires organization membership", async () => {
    const created = await harness.createDelivery("POD-PERMISSION");

    const outsiderCookie = await signUpAsRegularUser(
      harness.app,
      `${randomUUID()}@outsider.test`
    );

    await getProof(created.id, outsiderCookie).expect(403);
  });
});
