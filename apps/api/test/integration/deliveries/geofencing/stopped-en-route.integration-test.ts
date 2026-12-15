import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import { deliveryTrackingSessions } from "@/core/database/schemas";
import { StopVisitsService } from "@/deliveries/geofencing/stop-visits.service";
import { TrackingSessionsRepository } from "@/deliveries/tracking/tracking-sessions.repository";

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
const STOP: Place = offset(ORIGIN, -80_000);
// A rest area on the way, 10 km south of the origin.
const REST_AREA: Place = offset(ORIGIN, -10_000);

async function storedStretch(sessionId: string) {
  const [session] = await db
    .select({
      since: deliveryTrackingSessions.stationarySince,
      pointAt: deliveryTrackingSessions.stationaryPointAt,
    })
    .from(deliveryTrackingSessions)
    .where(eq(deliveryTrackingSessions.id, sessionId));

  return session;
}

/** Ten minutes of driving south, then `parkedMinutes` fixes jittering at the rest area. */
function driveAndPark(parkedMinutes: number): PointSpec[] {
  const driving = Array.from({ length: 10 }, (_, minute) => ({
    ...offset(ORIGIN, -minute * 1000),
    sequence: minute,
    minute,
  }));

  const parked = Array.from({ length: parkedMinutes }, (_, index) => ({
    ...offset(REST_AREA, index % 2 === 0 ? 30 : -30, 20),
    sequence: 10 + index,
    minute: 10 + index,
  }));

  return [...driving, ...parked];
}

describe("stopped en route (integration)", () => {
  let moduleRef: TestingModule;
  let engine: StopVisitsService;
  let trackingSessions: TrackingSessionsRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      ...GEOFENCE_ENGINE_PROVIDERS,
      TrackingSessionsRepository,
    ]);

    engine = moduleRef.get(StopVisitsService);
    trackingSessions = moduleRef.get(TrackingSessionsRepository);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("stores the stretch where the truck halted and clears it once it drives on", async () => {
    const { session } = await createGeofenceScenario([STOP]);

    await insertPoints(session.id, driveAndPark(30));
    await engine.evaluateNextPage(session.id);

    expect(await storedStretch(session.id)).toStrictEqual({
      since: new Date(SESSION_START + 10 * 60_000),
      pointAt: new Date(SESSION_START + 39 * 60_000),
    });

    await insertPoints(session.id, [
      { ...offset(REST_AREA, -2000), sequence: 40, minute: 41 },
      { ...offset(REST_AREA, -3000), sequence: 41, minute: 42 },
    ]);

    await engine.evaluateNextPage(session.id);

    expect(await storedStretch(session.id)).toStrictEqual({
      since: new Date(SESSION_START + 42 * 60_000),
      pointAt: new Date(SESSION_START + 42 * 60_000),
    });
  });

  it("stores the same stretch when the points arrive late and out of order", async () => {
    const inOrder = await createGeofenceScenario([STOP]);
    const shuffled = await createGeofenceScenario([STOP]);
    const points = driveAndPark(30);

    await insertPoints(inOrder.session.id, points);
    await engine.evaluateNextPage(inOrder.session.id);

    // The later half is evaluated first; the earlier half lands below the
    // cursor, as an upload after a long offline stretch does, and is replayed.
    await insertPoints(shuffled.session.id, points.slice(20));
    await engine.evaluateNextPage(shuffled.session.id);
    await insertPoints(shuffled.session.id, points.slice(0, 20));
    await trackingSessions.markGeofenceRewind(shuffled.session.id, 0);
    await engine.evaluateNextPage(shuffled.session.id);

    expect(await storedStretch(shuffled.session.id)).toStrictEqual(
      await storedStretch(inOrder.session.id)
    );
  });

  it("stores nothing while the truck waits at a planned stop", async () => {
    const { session } = await createGeofenceScenario([STOP]);

    await insertPoints(
      session.id,
      Array.from({ length: 40 }, (_, minute) => ({
        ...offset(STOP, minute % 2 === 0 ? 20 : -20),
        sequence: minute,
        minute,
      }))
    );

    await engine.evaluateNextPage(session.id);

    expect(await storedStretch(session.id)).toStrictEqual({
      since: null,
      pointAt: null,
    });
  });
});
