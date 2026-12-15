import type { TestingModule } from "@nestjs/testing";
import { eq, sql } from "drizzle-orm";

import {
  deliveryActivityEvents,
  deliveryTrackingSessions,
  stopVisits,
} from "@/core/database/schemas";
import { ContainmentRepository } from "@/deliveries/geofencing/containment.repository";
import { StopVisitsService } from "@/deliveries/geofencing/stop-visits.service";
import { TrackingSessionsRepository } from "@/deliveries/tracking/tracking-sessions.repository";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import {
  createGeofenceScenario,
  switchDetectionOff,
  GEOFENCE_ENGINE_PROVIDERS,
  insertPoints,
  offset,
  visitsOf,
  visitTrack,
} from "./geofencing.fixtures";
import type { Place, PointSpec } from "./geofencing.fixtures";

const SKOPJE: Place = { latitude: 41.9981, longitude: 21.4254 };
const OHRID: Place = { latitude: 41.1172, longitude: 20.8016 };

/** Visit times without the stop, which differs between two scenarios. */
function withoutStop(rows: Awaited<ReturnType<typeof visitsOf>>) {
  return rows.map(({ stopId: _stopId, ...times }) => times);
}

/** The pickup visit's points in `visitTrack` (sequences 2 to 22). */
function isVisit(point: PointSpec) {
  return point.sequence >= 2 && point.sequence <= 22;
}

describe("geofence engine (integration)", () => {
  let moduleRef: TestingModule;
  let engine: StopVisitsService;
  let containment: ContainmentRepository;
  let trackingSessions: TrackingSessionsRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      ...GEOFENCE_ENGINE_PROVIDERS,
      TrackingSessionsRepository,
    ]);

    engine = moduleRef.get(StopVisitsService);
    containment = moduleRef.get(ContainmentRepository);
    trackingSessions = moduleRef.get(TrackingSessionsRepository);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  async function evaluateAll(sessionId: string) {
    for (let page = 0; page < 50; page += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Pages are evaluated in order.
      const { more } = await engine.evaluateNextPage(sessionId);

      if (!more) {
        return;
      }
    }
  }

  async function flags(session: {
    id: string;
    organizationId: string;
    deliveryId: string;
  }) {
    const points = await containment.findFlaggedPoints({
      sessionId: session.id,
      organizationId: session.organizationId,
      deliveryId: session.deliveryId,
      nextStopId: null,
      afterSequence: null,
      limit: 500,
    });

    return points.map((point) => ({
      sequence: point.sequence,
      arrival: point.insideArrival.length > 0,
      exit: point.insideExit.length > 0,
    }));
  }

  describe("containment query", () => {
    it("places points against a circle's arrival area and its wider exit boundary", async () => {
      const { session } = await createGeofenceScenario([
        { ...SKOPJE, arrivalArea: { kind: "circle", radiusMeters: 200 } },
      ]);

      await insertPoints(session.id, [
        { ...offset(SKOPJE, 150), sequence: 0, minute: 1 },
        { ...offset(SKOPJE, 250), sequence: 1, minute: 2 },
        { ...offset(SKOPJE, 350), sequence: 2, minute: 3 },
      ]);

      expect(await flags(session)).toEqual([
        { sequence: 0, arrival: true, exit: true },
        { sequence: 1, arrival: false, exit: true },
        { sequence: 2, arrival: false, exit: false },
      ]);
    });

    it("uses a concave outline instead of the circle, its boundary included", async () => {
      // A U-shaped yard opening north; the notch is outside it.
      const ring: [number, number][] = [
        [0, 0],
        [300, 0],
        [300, 300],
        [200, 300],
        [200, 100],
        [100, 100],
        [100, 300],
        [0, 300],
        [0, 0],
      ].map(([east = 0, north = 0]) => {
        const corner = offset(SKOPJE, north, east);

        return [corner.longitude, corner.latitude];
      });

      const { session } = await createGeofenceScenario([
        {
          ...SKOPJE,
          arrivalArea: {
            kind: "outline",
            outline: { type: "Polygon", coordinates: [ring] },
          },
        },
      ]);

      const vertex = ring[2] ?? [0, 0];

      await insertPoints(session.id, [
        { ...offset(SKOPJE, 50, 50), sequence: 0, minute: 1 },
        { ...offset(SKOPJE, 250, 150), sequence: 1, minute: 2 },
        { latitude: vertex[1], longitude: vertex[0], sequence: 2, minute: 3 },
        { ...offset(SKOPJE, 250, 150 + 0), sequence: 3, minute: 4 },
        { ...offset(SKOPJE, 450, 150), sequence: 4, minute: 5 },
      ]);

      expect(await flags(session)).toEqual([
        { sequence: 0, arrival: true, exit: true },
        // In the notch: outside the outline but within its 75 m exit margin.
        { sequence: 1, arrival: false, exit: true },
        { sequence: 2, arrival: true, exit: true },
        { sequence: 3, arrival: false, exit: true },
        { sequence: 4, arrival: false, exit: false },
      ]);
    });

    it("measures on the globe near the poles and across the antimeridian", async () => {
      const arctic: Place = { latitude: 70.66, longitude: 23.68 };
      const dateLine: Place = { latitude: -17, longitude: 179.9995 };

      const { session } = await createGeofenceScenario([arctic, dateLine]);

      await insertPoints(session.id, [
        // 120 m east at 70°N is 0.0031° of longitude: inside 150 m.
        { ...offset(arctic, 0, 120), sequence: 0, minute: 1 },
        { ...offset(arctic, 0, 400), sequence: 1, minute: 2 },
        // ~106 m away on the other side of the date line.
        { latitude: -17, longitude: -179.9995, sequence: 2, minute: 3 },
      ]);

      expect(await flags(session)).toEqual([
        { sequence: 0, arrival: true, exit: true },
        { sequence: 1, arrival: false, exit: false },
        { sequence: 2, arrival: true, exit: true },
      ]);
    });

    it("never uses another organization's stops as candidates", async () => {
      const own = await createGeofenceScenario([OHRID]);
      await createGeofenceScenario([SKOPJE]);

      await insertPoints(own.session.id, [
        { ...SKOPJE, sequence: 0, minute: 1 },
      ]);

      expect(await flags(own.session)).toEqual([
        { sequence: 0, arrival: false, exit: false },
      ]);
    });
  });

  describe("evaluation", () => {
    const track = (first = 0) =>
      visitTrack(SKOPJE, {
        startMinute: 1,
        firstSequence: first,
        stayMinutes: 20,
      });

    it("records a confirmed, closed visit with capture times, shown in the activity when detection is off", async () => {
      const { session, stopIds } = await createGeofenceScenario([
        SKOPJE,
        OHRID,
      ]);

      await switchDetectionOff(session.organizationId);
      await insertPoints(session.id, track());

      await evaluateAll(session.id);

      expect(await visitsOf(session.deliveryId)).toEqual([
        {
          stopId: stopIds[0],
          enteredAt: new Date("2026-10-29T12:03:00.000Z"),
          confirmedAt: new Date("2026-10-29T12:06:00.000Z"),
          lastInsideAt: new Date("2026-10-29T12:23:00.000Z"),
          exitedAt: new Date("2026-10-29T12:23:00.000Z"),
        },
      ]);

      const activity = await db
        .select({ details: deliveryActivityEvents.details })
        .from(deliveryActivityEvents)
        .where(eq(deliveryActivityEvents.deliveryId, session.deliveryId));

      expect(activity).toEqual([
        {
          details: expect.objectContaining({
            kind: "stop_visit",
            stopId: stopIds[0],
          }),
        },
      ]);
    });

    it("gives identical visits for in-order and shuffled batches", async () => {
      const points = track();
      const inOrder = await createGeofenceScenario([SKOPJE]);
      await insertPoints(inOrder.session.id, points);
      await evaluateAll(inOrder.session.id);

      const shuffled = await createGeofenceScenario([SKOPJE]);

      const batches: PointSpec[][] = [
        points.filter((point) => point.sequence % 3 === 2),
        points.filter((point) => point.sequence % 3 === 0),
        points.filter((point) => point.sequence % 3 === 1),
      ];

      for (const batch of batches) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Batches arrive one after another.
        await insertPoints(shuffled.session.id, batch);
        // oxlint-disable-next-line eslint/no-await-in-loop -- Each upload is evaluated before the next arrives.
        await evaluateAll(shuffled.session.id);
      }

      expect(withoutStop(await visitsOf(shuffled.session.deliveryId))).toEqual(
        withoutStop(await visitsOf(inOrder.session.deliveryId))
      );
    });

    it("replays a late upload after the gap grace and adds the visit it missed", async () => {
      const { session } = await createGeofenceScenario([SKOPJE]);
      const points = track();
      const longAgo = new Date(Date.now() - 60 * 60_000);

      // The visit's points are missing; the rest arrived long ago, so the gap is given up on.
      await insertPoints(
        session.id,
        points
          .filter((point) => !isVisit(point))
          .map((point) => ({ ...point, receivedAt: longAgo }))
      );

      await evaluateAll(session.id);
      expect(await visitsOf(session.deliveryId)).toEqual([]);

      await insertPoints(session.id, points.filter(isVisit));
      await trackingSessions.markGeofenceRewind(session.id, 2);
      await evaluateAll(session.id);

      expect(await visitsOf(session.deliveryId)).toEqual([
        expect.objectContaining({
          enteredAt: new Date("2026-10-29T12:03:00.000Z"),
          exitedAt: new Date("2026-10-29T12:23:00.000Z"),
        }),
      ]);

      const [progress] = await db
        .select({ rewind: deliveryTrackingSessions.geofenceRewindSequence })
        .from(deliveryTrackingSessions)
        .where(eq(deliveryTrackingSessions.id, session.id));

      expect(progress?.rewind).toBeNull();
    });

    it("changes nothing when a job is duplicated or two run at once", async () => {
      const { session } = await createGeofenceScenario([SKOPJE]);
      await switchDetectionOff(session.organizationId);
      await insertPoints(session.id, track());

      await Promise.all([evaluateAll(session.id), evaluateAll(session.id)]);
      const first = await visitsOf(session.deliveryId);
      await evaluateAll(session.id);

      expect(await visitsOf(session.deliveryId)).toEqual(first);
      expect(first).toHaveLength(1);

      const activityCount = await db.$count(
        deliveryActivityEvents,
        eq(deliveryActivityEvents.deliveryId, session.deliveryId)
      );

      expect(activityCount).toBe(1);
    });

    it("keeps visits when the route is purged after retention", async () => {
      const { session } = await createGeofenceScenario([SKOPJE]);
      await insertPoints(session.id, track());
      await evaluateAll(session.id);

      await db
        .delete(deliveryTrackingSessions)
        .where(eq(deliveryTrackingSessions.id, session.id));

      const kept = await db
        .select({ sessionId: stopVisits.sessionId })
        .from(stopVisits)
        .where(eq(stopVisits.deliveryId, session.deliveryId));

      expect(kept).toEqual([{ sessionId: null }]);
    });
  });

  it("reads one session's page by index, never scanning the points table", async () => {
    const { session } = await createGeofenceScenario([SKOPJE]);

    // Bulk history for other sessions so the planner faces a realistic table.
    for (let index = 0; index < 20; index += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Fixtures are created one after another.
      const other = await createGeofenceScenario([OHRID]);

      // oxlint-disable-next-line eslint/no-await-in-loop -- Fixtures are created one after another.
      await db.execute(sql`
        INSERT INTO delivery_tracking_points
          (session_id, sequence, client_captured_at, captured_at, latitude, longitude, accuracy)
        SELECT ${other.session.id}, n, ${"2026-10-29T12:00:00Z"}::timestamptz + n * interval '1 minute',
          ${"2026-10-29T12:00:00Z"}::timestamptz + n * interval '1 minute', 41.1, 20.8, 5
        FROM generate_series(0, 1999) AS n
      `);
    }

    await insertPoints(
      session.id,
      visitTrack(SKOPJE, { startMinute: 1, firstSequence: 0, stayMinutes: 20 })
    );

    await db.execute(sql`ANALYZE delivery_tracking_points`);

    const plan = await db.execute<{ "QUERY PLAN": string }>(sql`
      EXPLAIN SELECT sequence FROM delivery_tracking_points
      WHERE session_id = ${session.id} AND sequence > ${-1}
      ORDER BY sequence LIMIT 500
    `);

    const text = plan.rows.map((row) => row["QUERY PLAN"]).join("\n");

    // Either session index (sequence or capture time) bounds the read to the session.
    expect(text).toMatch(
      /(?:Index (?:Only )?Scan using|Bitmap Index Scan on) tracking_points_session_/u
    );

    expect(text).not.toContain("Seq Scan on delivery_tracking_points");
  });
});
