import type { TestingModule } from "@nestjs/testing";
import { eq, sql } from "drizzle-orm";

import { deliveryTrackingSessions } from "@/core/database/schemas";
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
import type { Place } from "./geofencing.fixtures";

const PICKUP: Place = { latitude: 39.96, longitude: -83 };
const DROP: Place = { latitude: 39.1, longitude: -84.5 };

const minute = (value: number) => new Date(SESSION_START + value * 60_000);

async function lastPositionOf(sessionId: string) {
  const [row] = await db
    .select({
      at: deliveryTrackingSessions.lastPositionAt,
      latitude: sql<number>`ST_Y(${deliveryTrackingSessions.lastPosition}::geometry)`,
    })
    .from(deliveryTrackingSessions)
    .where(eq(deliveryTrackingSessions.id, sessionId));

  return row;
}

describe("tracking session last position (integration)", () => {
  let moduleRef: TestingModule;
  let engine: StopVisitsService;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule(GEOFENCE_ENGINE_PROVIDERS);
    engine = moduleRef.get(StopVisitsService);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("keeps the newest accepted point and never moves back for late points", async () => {
    const { session } = await createGeofenceScenario([PICKUP, DROP]);
    // About 60 km/h, so no point reads as a spike.
    const far = offset(PICKUP, 1000);

    await insertPoints(session.id, [
      { ...offset(PICKUP, 3000), sequence: 1, minute: 1 },
      { ...offset(PICKUP, 2000), sequence: 2, minute: 2 },
      { ...far, sequence: 3, minute: 3 },
      // Too vague to trust: never the last position, though newest.
      { ...PICKUP, sequence: 4, minute: 4, accuracy: 500 },
    ]);

    await engine.evaluateNextPage(session.id);

    const afterFirstPage = await lastPositionOf(session.id);

    expect(afterFirstPage?.at).toStrictEqual(minute(3));
    expect(afterFirstPage?.latitude).toBeCloseTo(far.latitude, 6);

    // A queued upload captured earlier arrives after the newer points.
    await insertPoints(session.id, [
      { ...offset(PICKUP, 2500), sequence: 5, minute: 2.5 },
    ]);

    await engine.evaluateNextPage(session.id);

    const afterLatePoint = await lastPositionOf(session.id);

    expect(afterLatePoint?.at).toStrictEqual(minute(3));
    expect(afterLatePoint?.latitude).toBeCloseTo(far.latitude, 6);

    await insertPoints(session.id, [
      { ...offset(PICKUP, -1000), sequence: 6, minute: 6 },
    ]);

    await engine.evaluateNextPage(session.id);

    const afterNewerPoint = await lastPositionOf(session.id);

    expect(afterNewerPoint?.at).toStrictEqual(minute(6));
  });
});
