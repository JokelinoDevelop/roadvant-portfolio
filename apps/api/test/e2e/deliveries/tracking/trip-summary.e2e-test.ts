import { randomUUID } from "node:crypto";

import { haversineMeters } from "@roadvant/shared/geo-distance";
import { asc, eq } from "drizzle-orm";
import request from "supertest";

import { deliveries, deliveryStops } from "@/core/database/schemas";
import { TrackingRetentionService } from "@/deliveries/tracking/retention/tracking-retention.service";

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

/** One sample a minute, moving north by 0.009° (about 1 km) each time. */
function drivingPoints(fromMinute: number, count: number, sequenceFrom = 0) {
  return Array.from({ length: count }, (_, index) => ({
    sequence: sequenceFrom + index,
    capturedAt: minutesAfterStart(fromMinute + index),
    latitude: 41 + index * 0.009,
    longitude: 21,
    accuracy: 10,
  }));
}

function currentStops(deliveryId: string) {
  return db
    .select()
    .from(deliveryStops)
    .where(eq(deliveryStops.deliveryId, deliveryId))
    .orderBy(asc(deliveryStops.position));
}

describe("trip summary (e2e)", () => {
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

  function getSummary(deliveryId: string, cookie = harness.brokerCookie) {
    return request(harness.app.getHttpServer())
      .get(`/api/v1/deliveries/${deliveryId}/trip-summary`)
      .set("Cookie", cookie);
  }

  it("summarizes the delivery's own samples and stop milestones", async () => {
    const delivery = await harness.createDelivery("SUMMARY-SHAPE");
    const other = await harness.createDelivery("SUMMARY-OTHER");
    const driver = await createHistoryDriver(harness.app, "Summary Driver");
    const session = await createHistorySession(delivery.id, driver);
    const otherSession = await createHistorySession(other.id, driver);

    await db
      .update(deliveries)
      .set({ status: "completed", completedAt: minutesAfterStart(60) })
      .where(eq(deliveries.id, delivery.id));

    const route = drivingPoints(0, 6);

    await insertPoints(session.id, [
      ...route,
      // Too vague to measure with.
      {
        sequence: 6,
        capturedAt: minutesAfterStart(6),
        latitude: 42,
        longitude: 22,
        accuracy: 400,
      },
      // After the server end at minute 60: hidden like in history reads.
      ...drivingPoints(61, 3, 7),
    ]);

    await insertPoints(otherSession.id, drivingPoints(0, 20));

    const [pickup, dropoff] = await currentStops(delivery.id);

    if (!(pickup && dropoff)) {
      throw new Error("Missing stop fixtures");
    }

    await db
      .update(deliveryStops)
      .set({
        appointmentStart: minutesAfterStart(-30),
        appointmentEnd: minutesAfterStart(-10),
        arrivedAt: minutesAfterStart(-5),
        departedAt: minutesAfterStart(20),
      })
      .where(eq(deliveryStops.id, pickup.id));

    await db
      .update(deliveryStops)
      .set({ arrivedAt: minutesAfterStart(55) })
      .where(eq(deliveryStops.id, dropoff.id));

    const [first] = route;
    const last = route.at(-1);

    if (!(first && last)) {
      throw new Error("Missing route fixture");
    }

    const response = await getSummary(delivery.id).expect(200);

    expect(response.body).toStrictEqual({
      inProgress: false,
      trackedFrom: minutesAfterStart(0).toISOString(),
      trackedUntil: minutesAfterStart(5).toISOString(),
      distanceMeters: Math.round(5 * haversineMeters(first, route[1] ?? last)),
      drivingMinutes: 5,
      stoppedMinutes: 0,
      untrackedMinutes: 0,
      stopPeriodCount: 0,
      sampleCount: 7,
      discardedSampleCount: 1,
      stops: [
        {
          stopId: pickup.id,
          arrivedAt: minutesAfterStart(-5).toISOString(),
          departedAt: minutesAfterStart(20).toISOString(),
          dwellMinutes: 25,
          arrivalTiming: "late",
        },
        {
          stopId: dropoff.id,
          arrivedAt: minutesAfterStart(55).toISOString(),
          departedAt: null,
          dwellMinutes: null,
          arrivalTiming: null,
        },
      ],
      routeHistoryRemovedAt: null,
    });
  });

  it("reports an active delivery without samples as in progress with empty figures", async () => {
    const delivery = await harness.createDelivery("SUMMARY-EMPTY");

    await db
      .update(deliveries)
      .set({ status: "active" })
      .where(eq(deliveries.id, delivery.id));

    const response = await getSummary(delivery.id).expect(200);

    expect(response.body).toMatchObject({
      inProgress: true,
      trackedFrom: null,
      trackedUntil: null,
      distanceMeters: 0,
      sampleCount: 0,
    });
  });

  it("hides other organizations' deliveries and requires permission", async () => {
    const { foreignDeliveryId, ownDeliveryId } =
      await createForeignOrganizationDelivery(harness);

    await getSummary(foreignDeliveryId).expect(404);
    await getSummary(randomUUID()).expect(404);
    await getSummary("not-a-uuid").expect(400);

    const outsiderCookie = await signUpAsRegularUser(
      harness.app,
      `${randomUUID()}@outsider.test`
    );

    await getSummary(ownDeliveryId, outsiderCookie).expect(403);
  });

  it("keeps the trip figures once the route is purged after the retention period", async () => {
    const delivery = await harness.createDelivery("SUMMARY-PURGED");
    const driver = await createHistoryDriver(harness.app, "Purged Driver");
    const session = await createHistorySession(delivery.id, driver);
    await insertPoints(session.id, drivingPoints(0, 6));

    await db
      .update(deliveries)
      .set({
        status: "completed",
        completedAt: new Date("2020-01-01T00:00:00Z"),
      })
      .where(eq(deliveries.id, delivery.id));

    const beforePurge = await getSummary(delivery.id).expect(200);

    await harness.app
      .get(TrackingRetentionService)
      .purgeBatch(new Date(), new Set());

    const afterPurge = await getSummary(delivery.id).expect(200);

    expect(afterPurge.body).toStrictEqual({
      ...beforePurge.body,
      routeHistoryRemovedAt: expect.any(String),
    });

    expect(beforePurge.body.routeHistoryRemovedAt).toBeNull();

    await request(harness.app.getHttpServer())
      .get(`/api/v1/deliveries/${delivery.id}/tracking-sessions`)
      .set("Cookie", harness.brokerCookie)
      .expect(200, { data: [] });
  });
});
