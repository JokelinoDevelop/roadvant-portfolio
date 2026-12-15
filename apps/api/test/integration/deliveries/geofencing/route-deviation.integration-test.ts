import type { TestingModule } from "@nestjs/testing";
import { eq, sql } from "drizzle-orm";

import { deliveryTrackingSessions } from "@/core/database/schemas";
import { RouteCorridorRepository } from "@/deliveries/geofencing/route-corridor.repository";
import { StopVisitsService } from "@/deliveries/geofencing/stop-visits.service";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import {
  createGeofenceScenario,
  GEOFENCE_ENGINE_PROVIDERS,
  insertPoints,
  offset,
  SESSION_START,
} from "./geofencing.fixtures";
import type { Place, PointSpec } from "./geofencing.fixtures";

const ORIGIN: Place = { latitude: 41.9981, longitude: 21.4254 };
// About 80 km south: the first stop, reached along a straight "road".
const STOP: Place = offset(ORIGIN, -80_000);
const LATER_STOP: Place = offset(ORIGIN, -160_000);

/** A provider's encoded polyline for a straight road, made by PostGIS. */
async function encodedRoad(from: Place, to: Place) {
  const result = await db.execute<{ encoded: string }>(
    sql`SELECT ST_AsEncodedPolyline(ST_MakeLine(
      ST_SetSRID(ST_MakePoint(${from.longitude}, ${from.latitude}), 4326),
      ST_SetSRID(ST_MakePoint(${to.longitude}, ${to.latitude}), 4326)
    ), 5) AS encoded`
  );

  return result.rows[0]?.encoded ?? "";
}

async function sessionRoute(sessionId: string) {
  const [session] = await db
    .select({
      stopId: deliveryTrackingSessions.routePathStopId,
      offSince: deliveryTrackingSessions.routeOffSince,
    })
    .from(deliveryTrackingSessions)
    .where(eq(deliveryTrackingSessions.id, sessionId));

  return session;
}

/** One fix a minute from `startMinute`, `east` meters beside the road. */
function driveBeside(
  east: number,
  startMinute: number,
  firstSequence: number,
  minutes: number
): PointSpec[] {
  return Array.from({ length: minutes }, (_, index) => ({
    ...offset(ORIGIN, -(startMinute + index) * 1000, east),
    sequence: firstSequence + index,
    minute: startMinute + index,
  }));
}

describe("route deviation (integration)", () => {
  let moduleRef: TestingModule;
  let engine: StopVisitsService;
  let corridors: RouteCorridorRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      ...GEOFENCE_ENGINE_PROVIDERS,
      RouteCorridorRepository,
    ]);

    engine = moduleRef.get(StopVisitsService);
    corridors = moduleRef.get(RouteCorridorRepository);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("keeps one corridor per leg and marks a truck beyond it until it returns", async () => {
    const { session, stopIds } = await createGeofenceScenario([
      STOP,
      LATER_STOP,
    ]);

    const stopId = stopIds[0] ?? "";

    expect(await corridors.needsLegRoute(session.id, stopId)).toBe(true);

    await corridors.storeLegRoute(
      session.id,
      stopId,
      await encodedRoad(ORIGIN, STOP)
    );

    // A refresh for the same leg never replaces the corridor.
    expect(await corridors.needsLegRoute(session.id, stopId)).toBe(false);

    await corridors.storeLegRoute(
      session.id,
      stopId,
      await encodedRoad(LATER_STOP, STOP)
    );

    await insertPoints(session.id, [
      ...driveBeside(200, 0, 0, 5),
      // Twelve minutes 12 km east of the road.
      ...driveBeside(12_000, 5, 5, 12),
    ]);

    await engine.evaluateNextPage(session.id);

    expect(await sessionRoute(session.id)).toStrictEqual({
      stopId,
      offSince: new Date(SESSION_START + 5 * 60_000),
    });

    await insertPoints(session.id, driveBeside(300, 17, 17, 2));
    await engine.evaluateNextPage(session.id);

    const route = await sessionRoute(session.id);

    expect(route?.offSince).toBeNull();
  });

  it("marks nothing without a route, or with one for a stop that is no longer next", async () => {
    const { session, stopIds } = await createGeofenceScenario([
      STOP,
      LATER_STOP,
    ]);

    await insertPoints(session.id, driveBeside(12_000, 0, 0, 5));
    await engine.evaluateNextPage(session.id);

    const withoutRoute = await sessionRoute(session.id);

    expect(withoutRoute?.offSince).toBeNull();

    // A corridor for the later stop while the first is still next is stale.
    await corridors.storeLegRoute(
      session.id,
      stopIds[1] ?? "",
      await encodedRoad(ORIGIN, LATER_STOP)
    );

    await insertPoints(session.id, driveBeside(12_000, 5, 5, 12));
    await engine.evaluateNextPage(session.id);

    const withStaleRoute = await sessionRoute(session.id);

    expect(withStaleRoute?.offSince).toBeNull();
  });

  it("stores no corridor when the provider gave no road", async () => {
    const { session, stopIds } = await createGeofenceScenario([STOP]);

    await corridors.storeLegRoute(session.id, stopIds[0] ?? "", null);

    expect(await sessionRoute(session.id)).toStrictEqual({
      stopId: null,
      offSince: null,
    });
  });
});
