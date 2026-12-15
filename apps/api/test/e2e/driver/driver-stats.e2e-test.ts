import type { sendDriverRequestMail } from "@roadvant/email";
import { eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import { deliveries, deliveryStops } from "@/core/database/schemas";
import { routeKey } from "@/deliveries/routing/route-key";

import { db } from "../../helpers/test-database";
import { createDeliveriesHarness } from "../helpers/deliveries-harness";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendDriverRequestMail: vi.fn<typeof sendDriverRequestMail>(),
}));

const HOUR_MS = 60 * 60_000;

const coordinates = [
  { latitude: 41.99, longitude: 21.43 },
  { latitude: 41.12, longitude: 20.8 },
];

describe("driver stats (e2e)", () => {
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    harness = await createDeliveriesHarness();
    await harness.reset();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  /**
   * Accepts a request through the API, then completes it in the database with
   * a routed 160.9 km and one on-time and one late arrival, an hour ago.
   */
  async function completeDeliveryFor(email: string, cookie: string) {
    const delivery = await harness.createDelivery(`STATS-${email}`);
    const sent = await harness.send(delivery.id, email);
    const requestId = z.uuid().parse(sent.body.request.id);

    await request(harness.app.getHttpServer())
      .post(`/api/v1/driver/requests/${requestId}/accept`)
      .set("Cookie", cookie)
      .expect(200);

    const arrivedAt = new Date(Date.now() - HOUR_MS);

    const stops = await db
      .select({ id: deliveryStops.id })
      .from(deliveryStops)
      .where(eq(deliveryStops.deliveryId, delivery.id))
      .orderBy(deliveryStops.position);

    await Promise.all(
      stops.map((stop, index) =>
        db
          .update(deliveryStops)
          .set({
            ...coordinates[index],
            geocodeStatus: "resolved",
            arrivedAt,
            departedAt: arrivedAt,
            // The first window is still open on arrival; the second had closed.
            appointmentEnd: new Date(
              arrivedAt.getTime() + (index === 0 ? HOUR_MS : -HOUR_MS)
            ),
          })
          .where(eq(deliveryStops.id, stop.id))
      )
    );

    await db
      .update(deliveries)
      .set({
        status: "completed",
        completedAt: new Date(),
        drivingDistanceMeters: 160_934,
        drivingDistanceRouteKey: routeKey(coordinates),
      })
      .where(eq(deliveries.id, delivery.id));
  }

  it("returns the signed-in driver's month and nobody else's", async () => {
    const email = "stats-driver@roadvant.test";
    const driver = await harness.verifiedDriver(email);

    const otherDriver = await harness.verifiedDriver(
      "stats-other@roadvant.test"
    );

    await completeDeliveryFor(email, driver);

    await request(harness.app.getHttpServer())
      .get("/api/v1/driver/stats")
      .set("Cookie", driver)
      .expect(200)
      .expect({ completedDeliveries: 1, miles: 100, onTimeRate: 0.5 });

    await request(harness.app.getHttpServer())
      .get("/api/v1/driver/stats")
      .set("Cookie", otherDriver)
      .expect(200)
      .expect({ completedDeliveries: 0, miles: 0, onTimeRate: null });
  });

  it("requires a session", async () => {
    await request(harness.app.getHttpServer())
      .get("/api/v1/driver/stats")
      .expect(401);
  });
});
