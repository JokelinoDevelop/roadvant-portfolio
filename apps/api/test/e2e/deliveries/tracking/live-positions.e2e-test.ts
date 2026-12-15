import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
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

const capturedAt = new Date("2026-11-10T16:55:00.000Z");

describe("live positions (e2e)", () => {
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

  const getPositions = (
    query: Record<string, string> = {},
    cookie = harness.brokerCookie
  ) =>
    request(harness.app.getHttpServer())
      .get("/api/v1/deliveries/live-positions")
      .query(query)
      .set("Cookie", cookie);

  /** An active delivery whose driver's open session has saved one point. */
  async function trackedDelivery(loadNumber: string) {
    const { id } = await harness.createDelivery(loadNumber);
    const email = `${randomUUID()}@positions.test`;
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

    if (!driver || !delivery) {
      throw new Error("Missing tracking fixture");
    }

    const [assignment] = await db
      .insert(driverRequests)
      .values({
        acceptedAt: capturedAt,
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

    await db.insert(deliveryTrackingSessions).values({
      clientStartedAt: capturedAt,
      deliveryId: id,
      driverId: driver.id,
      id: sessionId,
      installationId: randomUUID(),
      organizationId: delivery.organizationId,
      requestId: assignment.id,
      serverStartedAt: capturedAt,
    });

    await db.insert(deliveryTrackingPoints).values({
      accuracy: 8,
      capturedAt,
      clientCapturedAt: capturedAt,
      latitude: 41.88,
      longitude: -87.63,
      sequence: 1,
      sessionId,
    });

    return id;
  }

  it("returns each tracked delivery's latest position for the list's filters", async () => {
    const deliveryId = await trackedDelivery("LIVE-1042");
    await trackedDelivery("LIVE-2001");

    const response = await getPositions({
      search: "1042",
      view: "ongoing",
    }).expect(200);

    expect(response.body).toStrictEqual({
      data: [
        {
          capturedAt: capturedAt.toISOString(),
          deliveryId,
          latitude: 41.88,
          loadNumber: "LIVE-1042",
          longitude: -87.63,
          // A truck that has not stayed put is never shown as stopped.
          stoppedMinutes: null,
        },
      ],
      // Its stops have not been located, so there is nothing else to frame.
      plannedStops: [],
    });
  });

  it("returns the located stops of the view's loads so the board can frame them without trucks", async () => {
    const { id: deliveryId } = await harness.createDelivery("PLAN-1042");
    await harness.createDelivery("PLAN-2001");

    const [pickup] = await db
      .update(deliveryStops)
      .set({ geocodeStatus: "resolved", latitude: 33.75, longitude: -84.39 })
      .where(
        and(
          eq(deliveryStops.deliveryId, deliveryId),
          eq(deliveryStops.position, 0)
        )
      )
      .returning();

    const response = await getPositions({ search: "PLAN-1042" }).expect(200);

    // No truck reports; only the located stop of the matching load is drawn.
    expect(response.body).toStrictEqual({
      data: [],
      plannedStops: [
        {
          deliveryId,
          latitude: 33.75,
          loadNumber: "PLAN-1042",
          longitude: -84.39,
          position: 0,
          stopId: pickup?.id,
          type: "pickup",
        },
      ],
    });
  });

  it("validates filters like the list does", async () => {
    await getPositions({ view: "everything" }).expect(400);
    await getPositions({ customerId: "not-a-uuid" }).expect(400);
  });

  it("requires organization membership", async () => {
    const outsiderCookie = await signUpAsRegularUser(
      harness.app,
      `${randomUUID()}@outsider.test`
    );

    await getPositions({}, outsiderCookie).expect(403);
  });
});
