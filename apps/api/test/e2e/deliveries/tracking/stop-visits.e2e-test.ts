import { randomUUID } from "node:crypto";

import { asc, eq } from "drizzle-orm";
import request from "supertest";

import { deliveries, deliveryStops } from "@/core/database/schemas";
import { StopVisitsService } from "@/deliveries/geofencing/stop-visits.service";

import { db } from "../../../helpers/test-database";
import { signUpAsRegularUser } from "../../helpers/auth-helper";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";
import {
  createForeignOrganizationDelivery,
  createHistoryDriver,
  createHistorySession,
  insertPoints,
  minutesAfterStart,
} from "./history-fixtures";

const PICKUP = { latitude: 41.9981, longitude: 21.4254 };

/** Approach, 10 minutes at the pickup, leave: one fix a minute. */
function pickupVisit() {
  const north = (meters: number) => PICKUP.latitude + meters / 111_320;

  const latitudes = [
    north(3000),
    north(1000),
    ...Array.from({ length: 11 }, () => PICKUP.latitude),
    north(-1000),
    north(-3000),
  ];

  return latitudes.map((latitude, index) => ({
    sequence: index,
    capturedAt: minutesAfterStart(index),
    latitude,
    longitude: PICKUP.longitude,
    accuracy: 8,
  }));
}

describe("stop visits (e2e)", () => {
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

  function listVisits(deliveryId: string, cookie = harness.brokerCookie) {
    return request(harness.app.getHttpServer())
      .get(`/api/v1/deliveries/${deliveryId}/stop-visits`)
      .set("Cookie", cookie);
  }

  async function placePickup(deliveryId: string) {
    const [pickup] = await db
      .select({ id: deliveryStops.id })
      .from(deliveryStops)
      .where(eq(deliveryStops.deliveryId, deliveryId))
      .orderBy(asc(deliveryStops.position));

    if (!pickup) {
      throw new Error("Missing pickup fixture");
    }

    await db
      .update(deliveryStops)
      .set({ ...PICKUP, geocodeStatus: "resolved" })
      .where(eq(deliveryStops.id, pickup.id));

    return pickup.id;
  }

  it("lists the visits the engine recorded from the delivery's points", async () => {
    const delivery = await harness.createDelivery("VISITS-OWN");
    const pickupId = await placePickup(delivery.id);
    const driver = await createHistoryDriver(harness.app, "Visit Driver");
    const session = await createHistorySession(delivery.id, driver);

    await db
      .update(deliveries)
      .set({ status: "active" })
      .where(eq(deliveries.id, delivery.id));

    await insertPoints(session.id, pickupVisit());
    await harness.app.get(StopVisitsService).evaluateNextPage(session.id);

    const response = await listVisits(delivery.id).expect(200);

    expect(response.body).toStrictEqual({
      data: [
        {
          id: expect.any(String),
          stopId: pickupId,
          sessionId: session.id,
          enteredAt: minutesAfterStart(2).toISOString(),
          confirmedAt: minutesAfterStart(5).toISOString(),
          exitedAt: minutesAfterStart(12).toISOString(),
          lastInsideAt: minutesAfterStart(12).toISOString(),
        },
      ],
    });
  });

  it("hides other organizations' deliveries and requires permission", async () => {
    const { foreignDeliveryId, ownDeliveryId } =
      await createForeignOrganizationDelivery(harness);

    await listVisits(foreignDeliveryId).expect(404);
    await listVisits(randomUUID()).expect(404);
    await listVisits("not-a-uuid").expect(400);

    const outsiderCookie = await signUpAsRegularUser(
      harness.app,
      `${randomUUID()}@outsider.test`
    );

    await listVisits(ownDeliveryId, outsiderCookie).expect(403);
  });

  it("saves a stop's arrival area and rejects an outline that crosses itself", async () => {
    const delivery = await harness.createDelivery("VISITS-AREA");
    const pickupId = await placePickup(delivery.id);

    const updated = await request(harness.app.getHttpServer())
      .patch(`/api/v1/deliveries/${delivery.id}/stops/${pickupId}`)
      .set("Cookie", harness.brokerCookie)
      .send({ arrivalArea: { kind: "circle", radiusMeters: 400 } })
      .expect(200);

    expect(updated.body.stops[0].arrivalArea).toStrictEqual({
      kind: "circle",
      radiusMeters: 400,
    });

    const { latitude: lat, longitude: lng } = PICKUP;

    const bowtie = [
      [lng - 0.001, lat - 0.001],
      [lng + 0.001, lat + 0.001],
      [lng + 0.001, lat - 0.001],
      [lng - 0.001, lat + 0.001],
      [lng - 0.001, lat - 0.001],
    ];

    const rejected = await request(harness.app.getHttpServer())
      .patch(`/api/v1/deliveries/${delivery.id}/stops/${pickupId}`)
      .set("Cookie", harness.brokerCookie)
      .send({
        arrivalArea: {
          kind: "outline",
          outline: { type: "Polygon", coordinates: [bowtie] },
        },
      })
      .expect(400);

    expect(rejected.body.message).toBe("The outline crosses itself");
  });
});
