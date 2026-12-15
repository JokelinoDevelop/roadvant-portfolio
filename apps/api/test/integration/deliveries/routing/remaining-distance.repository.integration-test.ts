import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import {
  deliveryStops,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
} from "@/core/database/schemas";
import { RemainingDistanceRepository } from "@/deliveries/routing/remaining-distance.repository";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import {
  createTrackingAssignment,
  insertTrackingSession,
} from "../tracking/tracking.fixtures";

function point(
  sessionId: string,
  sequence: number,
  capturedAt: string,
  latitude: number,
  longitude = -86
) {
  return {
    accuracy: 5,
    capturedAt: new Date(capturedAt),
    clientCapturedAt: new Date(capturedAt),
    latitude,
    longitude,
    sequence,
    sessionId,
  };
}

async function trackedTowardTwoStops() {
  const session = await createTrackingAssignment();
  await insertTrackingSession(session);

  const [first, second] = await db
    .insert(deliveryStops)
    .values(
      [0, 1].map((position) => ({
        deliveryId: session.deliveryId,
        geocodeStatus: "resolved" as const,
        latitude: 41.5 + position,
        longitude: -88.1,
        position,
        timeZone: "America/Chicago",
        type: position === 0 ? ("pickup" as const) : ("dropoff" as const),
      }))
    )
    .returning({ id: deliveryStops.id });

  if (!(first && second)) {
    throw new Error("Stop fixtures were not created");
  }

  return { first: first.id, second: second.id, sessionId: session.id };
}

function routeTo(stopId: string, pointAt: string) {
  return {
    distanceMeters: 341_000,
    durationSeconds: 12_600,
    pointAt: new Date(pointAt),
    stopId,
    stopLatitude: 41.5,
    stopLongitude: -88.1,
  };
}

async function stored(sessionId: string) {
  const [row] = await db
    .select()
    .from(deliveryTrackingSessions)
    .where(eq(deliveryTrackingSessions.id, sessionId));

  return row;
}

describe("remaining distance repository (integration)", () => {
  let moduleRef: TestingModule;
  let repository: RemainingDistanceRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([RemainingDistanceRepository]);
    repository = moduleRef.get(RemainingDistanceRepository);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("targets the latest captured point and the first stop not departed", async () => {
    const session = await createTrackingAssignment();
    await insertTrackingSession(session);

    await db.insert(deliveryTrackingPoints).values([
      point(session.id, 2, "2026-10-29T12:10:00Z", 36),
      // Uploaded later but captured earlier: not the latest position.
      point(session.id, 1, "2026-10-29T12:05:00Z", 35),
    ]);

    await db.insert(deliveryStops).values([
      {
        deliveryId: session.deliveryId,
        arrivedAt: new Date("2026-10-29T10:30:00Z"),
        departedAt: new Date("2026-10-29T11:00:00Z"),
        geocodeStatus: "resolved",
        latitude: 33.7,
        longitude: -84.5,
        position: 0,
        timeZone: "America/New_York",
        type: "pickup",
      },
      {
        deliveryId: session.deliveryId,
        geocodeStatus: "resolved",
        latitude: 41.5,
        longitude: -88.1,
        position: 1,
        timeZone: "America/Chicago",
        type: "dropoff",
      },
      // Departed out of order: its departure does not bound the next stop's visit.
      {
        deliveryId: session.deliveryId,
        arrivedAt: new Date("2026-10-29T11:30:00Z"),
        departedAt: new Date("2026-10-29T11:45:00Z"),
        geocodeStatus: "resolved",
        latitude: 42,
        longitude: -88,
        position: 2,
        timeZone: "America/Chicago",
        type: "dropoff",
      },
    ]);

    const target = await repository.findRouteTarget(session.deliveryId);

    expect(target).toStrictEqual({
      autoStopProgressEnabled: true,
      latestPoint: {
        capturedAt: new Date("2026-10-29T12:10:00Z"),
        latitude: 36,
        longitude: -86,
      },
      nextStop: {
        id: expect.any(String),
        position: 1,
        latitude: 41.5,
        longitude: -88.1,
      },
      sessionId: session.id,
      lastDepartureAt: new Date("2026-10-29T11:00:00Z"),
    });
  });

  describe("recording", () => {
    it("stores the route all or nothing and the visit check separately", async () => {
      const { first, sessionId } = await trackedTowardTwoStops();
      const pointAt = new Date("2026-10-29T12:10:00Z");

      await repository.recordRoute(
        sessionId,
        first,
        routeTo(first, "2026-10-29T12:10:00Z")
      );

      await repository.recordUnmarkedVisit(sessionId, first, {
        pointAt,
        stopId: first,
      });

      await expect(stored(sessionId)).resolves.toMatchObject({
        remainingDistanceMeters: 341_000,
        remainingDurationSeconds: 12_600,
        remainingPointAt: pointAt,
        remainingStopId: first,
        remainingStopLatitude: 41.5,
        remainingStopLongitude: -88.1,
        unmarkedVisitPointAt: pointAt,
        unmarkedVisitStopId: first,
      });

      // No route found leaves the visit check, which needs no routing.
      await repository.recordRoute(sessionId, first, null);

      await expect(stored(sessionId)).resolves.toMatchObject({
        remainingDistanceMeters: null,
        remainingStopId: null,
        unmarkedVisitStopId: first,
      });

      await repository.clearNextStop(sessionId);

      await expect(stored(sessionId)).resolves.toMatchObject({
        unmarkedVisitPointAt: null,
        unmarkedVisitStopId: null,
      });
    });

    it("ignores a job that finishes after a newer one moved on", async () => {
      const { first, second, sessionId } = await trackedTowardTwoStops();

      // A newer route from a later point is not replaced by an older one.
      await repository.recordRoute(
        sessionId,
        first,
        routeTo(first, "2026-10-29T12:10:00Z")
      );

      await repository.recordRoute(
        sessionId,
        first,
        routeTo(first, "2026-10-29T12:05:00Z")
      );

      await expect(stored(sessionId)).resolves.toMatchObject({
        remainingPointAt: new Date("2026-10-29T12:10:00Z"),
      });

      // Once the first stop is departed, a job still routing to it is stale.
      await db
        .update(deliveryStops)
        .set({
          arrivedAt: new Date("2026-10-29T12:00:00Z"),
          departedAt: new Date("2026-10-29T12:20:00Z"),
        })
        .where(eq(deliveryStops.id, first));

      await repository.recordRoute(
        sessionId,
        second,
        routeTo(second, "2026-10-29T12:21:00Z")
      );

      await repository.recordRoute(
        sessionId,
        first,
        routeTo(first, "2026-10-29T12:21:00Z")
      );

      await repository.recordUnmarkedVisit(sessionId, first, {
        pointAt: new Date("2026-10-29T12:21:00Z"),
        stopId: first,
      });

      await expect(stored(sessionId)).resolves.toMatchObject({
        remainingStopId: second,
        unmarkedVisitStopId: null,
      });
    });
  });

  it("reads a visit's points from the first one near the stop since a time", async () => {
    const session = await createTrackingAssignment();
    await insertTrackingSession(session);
    const stop = { latitude: 41.5, longitude: -88.1 };

    await db.insert(deliveryTrackingPoints).values([
      // Near the stop, but before the previous departure.
      point(session.id, 1, "2026-10-29T11:00:00Z", 41.5, -88.1),
      point(session.id, 2, "2026-10-29T12:00:00Z", 40, -88.1),
      // About 100 m from the stop: the visit starts here.
      point(session.id, 3, "2026-10-29T12:10:00Z", 41.5009, -88.1),
      point(session.id, 4, "2026-10-29T12:20:00Z", 41.5, -88.1),
      point(session.id, 5, "2026-10-29T12:30:00Z", 41.7, -88.1),
    ]);

    const visit = await repository.findVisitSamples(
      session.id,
      stop,
      new Date("2026-10-29T11:30:00Z")
    );

    expect(visit.map((sample) => sample.latitude)).toStrictEqual([
      41.5009, 41.5, 41.7,
    ]);

    const wholeSession = await repository.findVisitSamples(
      session.id,
      stop,
      null
    );

    expect(wholeSession).toHaveLength(5);
  });

  it("reads no points while none came near the stop", async () => {
    const session = await createTrackingAssignment();
    await insertTrackingSession(session);

    await db.insert(deliveryTrackingPoints).values([
      point(session.id, 1, "2026-10-29T12:00:00Z", 40, -88.1),
      // About 300 m east: outside the stop radius.
      point(session.id, 2, "2026-10-29T12:10:00Z", 41.5, -88.0964),
    ]);

    await expect(
      repository.findVisitSamples(
        session.id,
        { latitude: 41.5, longitude: -88.1 },
        null
      )
    ).resolves.toStrictEqual([]);
  });

  it("finds nothing before the session's first point", async () => {
    const session = await createTrackingAssignment();
    await insertTrackingSession(session);

    await expect(
      repository.findRouteTarget(session.deliveryId)
    ).resolves.toBeNull();
  });
});
