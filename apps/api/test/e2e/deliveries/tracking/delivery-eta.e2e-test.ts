import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import request from "supertest";

import {
  deliveries,
  deliveryStops,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  driverRequests,
  users,
} from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { signUpAsRegularUser } from "../../helpers/auth-helper";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const fromNow = (ms: number) => new Date(Date.now() + ms);

describe("delivery ETA (e2e)", () => {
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

  /**
   * An active delivery whose next stop's window ends in an hour and whose
   * session routed 2 minutes ago to that stop, 75 minutes of driving out.
   */
  async function deliveryRunningLate() {
    const { id } = await harness.createDelivery("ETA-LATE");
    const email = `${randomUUID()}@eta.test`;
    await signUpAsRegularUser(harness.app, email);

    const [driver] = await db
      .select()
      .from(users)
      .where(eq(users.email, email));

    const [delivery] = await db
      .update(deliveries)
      .set({ status: "active" })
      .where(eq(deliveries.id, id))
      .returning();

    const [nextStop] = await db
      .update(deliveryStops)
      .set({
        appointmentEnd: fromNow(60 * MINUTE_MS),
        geocodeStatus: "resolved",
        latitude: 41.5,
        longitude: -88.1,
      })
      .where(eq(deliveryStops.deliveryId, id))
      .returning();

    if (!(driver && delivery && nextStop)) {
      throw new Error("Missing ETA fixture");
    }

    const [assignment] = await db
      .insert(driverRequests)
      .values({
        acceptedAt: new Date(),
        acceptedBy: driver.id,
        deliveryId: id,
        email,
        matchedUserId: driver.id,
        senderId: delivery.createdBy,
        state: "accepted",
      })
      .returning();

    if (!assignment) {
      throw new Error("Missing assignment fixture");
    }

    const sessionId = randomUUID();
    const pointAt = fromNow(-2 * MINUTE_MS);

    await db.insert(deliveryTrackingSessions).values({
      clientStartedAt: fromNow(-HOUR_MS),
      deliveryId: id,
      driverId: driver.id,
      id: sessionId,
      installationId: randomUUID(),
      organizationId: delivery.organizationId,
      remainingDistanceMeters: 120_000,
      remainingDurationSeconds: 75 * 60,
      remainingPointAt: pointAt,
      remainingStopId: nextStop.id,
      remainingStopLatitude: 41.5,
      remainingStopLongitude: -88.1,
      requestId: assignment.id,
      serverStartedAt: fromNow(-HOUR_MS),
    });

    await db.insert(deliveryTrackingPoints).values({
      accuracy: 8,
      capturedAt: pointAt,
      clientCapturedAt: pointAt,
      latitude: 41.88,
      longitude: -87.63,
      sequence: 1,
      sessionId,
    });

    return { id, pointAt, stopId: nextStop.id };
  }

  it("exposes the ETA and running_late reason on list rows and detail", async () => {
    const { id, pointAt } = await deliveryRunningLate();

    const list = await request(harness.app.getHttpServer())
      .get("/api/v1/deliveries?view=attention")
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(list.body.meta.attentionCount).toBe(1);

    expect(list.body.data).toMatchObject([
      {
        id,
        attentionReasons: [{ kind: "running_late", minutesLate: 13 }],
        tracking: {
          eta: {
            basedOnLocationAt: pointAt.toISOString(),
            minutesFromWindow: 13,
          },
          progressMayBeStale: false,
          remainingDistanceMeters: 120_000,
        },
      },
    ]);

    const detail = await request(harness.app.getHttpServer())
      .get(`/api/v1/deliveries/${id}`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(detail.body).toMatchObject({
      eta: { minutesFromWindow: 13 },
      progressMayBeStale: false,
      remainingDistanceMeters: 120_000,
      remainingDurationSeconds: 75 * 60,
    });
  });

  it("hides the distance and ETA on list and detail once the stop moves", async () => {
    const { id, stopId } = await deliveryRunningLate();

    // A geocoded new address: same stop, another place than the route's.
    await db
      .update(deliveryStops)
      .set({ latitude: 40.7, longitude: -74 })
      .where(eq(deliveryStops.id, stopId));

    const list = await request(harness.app.getHttpServer())
      .get("/api/v1/deliveries?view=ongoing")
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(list.body.data).toMatchObject([
      { id, tracking: { eta: null, remainingDistanceMeters: null } },
    ]);

    expect(list.body.data[0].attentionReasons).toStrictEqual([]);

    const detail = await request(harness.app.getHttpServer())
      .get(`/api/v1/deliveries/${id}`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(detail.body).toMatchObject({
      eta: null,
      remainingDistanceMeters: null,
      remainingDurationSeconds: null,
    });
  });

  it("hides the ETA from users outside the organization", async () => {
    await deliveryRunningLate();

    const outsiderCookie = await signUpAsRegularUser(
      harness.app,
      `${randomUUID()}@outsider.test`
    );

    await request(harness.app.getHttpServer())
      .get("/api/v1/deliveries?view=attention")
      .set("Cookie", outsiderCookie)
      .expect(403);
  });
});
