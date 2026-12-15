import type { TestingModule } from "@nestjs/testing";
import { and, asc, eq, gte } from "drizzle-orm";

import {
  deliveryActivityEvents,
  deliveryStops,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  driverRequests,
  notifications,
  stopMilestoneHistory,
  stopVisits,
} from "@/core/database/schemas";
import { DeliveryTransactionsService } from "@/deliveries/delivery/delivery-transactions.service";
import { StopVisitsService } from "@/deliveries/geofencing/stop-visits.service";
import { MilestonesService } from "@/deliveries/stops/milestones.service";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import {
  addOwnerMembership,
  createDriverUser,
  createGeofenceScenario,
  switchDetectionOff,
  GEOFENCE_ENGINE_PROVIDERS,
  insertPoints,
  SESSION_START,
  visitTrack,
} from "./geofencing.fixtures";
import type { Place } from "./geofencing.fixtures";

const PICKUP: Place = { latitude: 41.9981, longitude: 21.4254 };
const DROPOFF: Place = { latitude: 41.1172, longitude: 20.8016 };

function minute(value: number) {
  return new Date(SESSION_START + value * 60_000);
}

/** The pickup visit of `visitTrack`: entered at minute 3, left at minute 23. */
const pickupTrack = () =>
  visitTrack(PICKUP, { startMinute: 1, firstSequence: 0, stayMinutes: 20 });

/** The pickup stay's first minutes, uploaded late in the replay test. */
function isLate(sequence: number) {
  return sequence >= 2 && sequence <= 6;
}

function stopsOf(deliveryId: string) {
  return db
    .select({
      id: deliveryStops.id,
      arrivedAt: deliveryStops.arrivedAt,
      departedAt: deliveryStops.departedAt,
      arrivalSource: deliveryStops.arrivalSource,
      departureSource: deliveryStops.departureSource,
      arrivalVisitId: deliveryStops.arrivalVisitId,
    })
    .from(deliveryStops)
    .where(eq(deliveryStops.deliveryId, deliveryId))
    .orderBy(asc(deliveryStops.position));
}

describe("detected arrivals and departures (integration)", () => {
  let moduleRef: TestingModule;
  let engine: StopVisitsService;
  let milestones: MilestonesService;
  let transactions: DeliveryTransactionsService;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule(GEOFENCE_ENGINE_PROVIDERS);

    engine = moduleRef.get(StopVisitsService);
    milestones = moduleRef.get(MilestonesService);
    transactions = moduleRef.get(DeliveryTransactionsService);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  /** An active delivery whose driver started the assignment, with a pickup visit uploaded. */
  async function startedTrip() {
    // A driver apart from the organization's members, who are told about it.
    const scenario = await createGeofenceScenario(
      [PICKUP, DROPOFF],
      await createDriverUser()
    );

    await db
      .update(driverRequests)
      .set({ startedAt: minute(0) })
      .where(eq(driverRequests.id, scenario.session.requestId));

    const [request] = await db
      .select({ senderId: driverRequests.senderId })
      .from(driverRequests)
      .where(eq(driverRequests.id, scenario.session.requestId));

    await addOwnerMembership(
      scenario.session.organizationId,
      request?.senderId ?? ""
    );

    await insertPoints(scenario.session.id, pickupTrack());

    return scenario;
  }

  async function evaluateAll(sessionId: string) {
    for (let page = 0; page < 20; page += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Pages are evaluated in order.
      const { more } = await engine.evaluateNextPage(sessionId);

      if (!more) {
        return;
      }
    }
  }

  it("records the next stop's arrival and departure with every consequence of a tap", async () => {
    const { session, stopIds } = await startedTrip();

    await evaluateAll(session.id);

    const [pickup, dropoff] = await stopsOf(session.deliveryId);

    expect(pickup).toMatchObject({
      arrivedAt: minute(3),
      departedAt: minute(23),
      arrivalSource: "detected",
      departureSource: "detected",
      arrivalVisitId: expect.any(String),
    });

    expect(dropoff).toMatchObject({ arrivedAt: null, departedAt: null });

    const history = await db
      .select({
        source: stopMilestoneHistory.source,
        actorId: stopMilestoneHistory.actorId,
      })
      .from(stopMilestoneHistory)
      .where(eq(stopMilestoneHistory.stopId, stopIds[0] ?? ""));

    expect(history).toStrictEqual([
      { source: "detected", actorId: session.driverId },
      { source: "detected", actorId: session.driverId },
    ]);

    const activity = await db
      .select({ details: deliveryActivityEvents.details })
      .from(deliveryActivityEvents)
      .where(eq(deliveryActivityEvents.deliveryId, session.deliveryId));

    expect(activity.map(({ details }) => details)).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "milestone",
          milestone: "arrival",
          source: "detected",
        }),
        expect.objectContaining({
          kind: "milestone",
          milestone: "departure",
          source: "detected",
        }),
      ])
    );

    const arrived = await db
      .select({ kind: notifications.kind })
      .from(notifications)
      .where(eq(notifications.organizationId, session.organizationId));

    expect(arrived.map(({ kind }) => kind)).toContain("stop_arrived");
  });

  it("confirms a detected arrival when the driver taps it later, keeping the time", async () => {
    const { session, stopIds } = await startedTrip();
    await evaluateAll(session.id);

    await transactions.withLockedDelivery(
      session.deliveryId,
      [session.driverId],
      () =>
        milestones.recordDriver(
          session.organizationId,
          session.deliveryId,
          stopIds[0] ?? "",
          "arrival",
          session.driverId
        )
    );

    const [pickup] = await stopsOf(session.deliveryId);

    expect(pickup).toMatchObject({
      arrivedAt: minute(3),
      arrivalSource: "detected",
    });

    const sources = await db
      .select({ source: stopMilestoneHistory.source })
      .from(stopMilestoneHistory)
      .where(eq(stopMilestoneHistory.stopId, stopIds[0] ?? ""));

    expect(sources.map(({ source }) => source).toSorted()).toStrictEqual([
      "detected",
      "detected",
      "driver",
    ]);
  });

  it("leaves exactly one arrival when a tap and detection race", async () => {
    const { session, stopIds } = await startedTrip();

    await Promise.all([
      evaluateAll(session.id),
      transactions.withLockedDelivery(
        session.deliveryId,
        [session.driverId],
        () =>
          milestones.recordDriver(
            session.organizationId,
            session.deliveryId,
            stopIds[0] ?? "",
            "arrival",
            session.driverId
          )
      ),
    ]);

    const arrivals = await db
      .select({ oldValue: stopMilestoneHistory.oldValue })
      .from(stopMilestoneHistory)
      .where(
        and(
          eq(stopMilestoneHistory.stopId, stopIds[0] ?? ""),
          eq(stopMilestoneHistory.milestone, "arrival")
        )
      );

    // One write of the arrival; a later tap may only confirm it.
    expect(arrivals.filter((row) => row.oldValue === null)).toHaveLength(1);
  });

  it("records nothing when the organization switched detection off, and shows the visit instead", async () => {
    const { session } = await startedTrip();

    await switchDetectionOff(session.organizationId);

    await evaluateAll(session.id);

    const [pickup] = await stopsOf(session.deliveryId);
    expect(pickup).toMatchObject({ arrivedAt: null, departedAt: null });

    const activity = await db
      .select({ details: deliveryActivityEvents.details })
      .from(deliveryActivityEvents)
      .where(eq(deliveryActivityEvents.deliveryId, session.deliveryId));

    expect(activity.map(({ details }) => details.kind)).toStrictEqual([
      "stop_visit",
    ]);
  });

  it("records nothing for a visit to a stop that is not next", async () => {
    const scenario = await createGeofenceScenario([DROPOFF, PICKUP]);

    await db
      .update(driverRequests)
      .set({ startedAt: minute(0) })
      .where(eq(driverRequests.id, scenario.session.requestId));

    await insertPoints(scenario.session.id, pickupTrack());
    await evaluateAll(scenario.session.id);

    const stops = await stopsOf(scenario.session.deliveryId);

    expect(stops.every((stop) => stop.arrivedAt === null)).toBeTruthy();
  });

  it("records nothing before the driver started the assignment", async () => {
    const scenario = await createGeofenceScenario([PICKUP, DROPOFF]);
    await insertPoints(scenario.session.id, pickupTrack());

    await evaluateAll(scenario.session.id);

    const [pickup] = await stopsOf(scenario.session.deliveryId);
    expect(pickup?.arrivedAt).toBeNull();
  });

  it("leaves a stay alone while its stop is being located again, recording no departure", async () => {
    const { session, stopIds } = await startedTrip();
    const pickupId = stopIds[0] ?? "";

    await db
      .delete(deliveryTrackingPoints)
      .where(
        and(
          eq(deliveryTrackingPoints.sessionId, session.id),
          gte(deliveryTrackingPoints.sequence, 12)
        )
      );

    await evaluateAll(session.id);

    // An address edit clears the position until geocoding answers.
    await db
      .update(deliveryStops)
      .set({ latitude: null, longitude: null, geocodeStatus: "pending" })
      .where(eq(deliveryStops.id, pickupId));

    await insertPoints(
      session.id,
      [12, 13, 14, 15].map((sequence) => ({
        ...PICKUP,
        sequence,
        minute: sequence + 1,
      }))
    );

    await evaluateAll(session.id);

    const [pickup] = await stopsOf(session.deliveryId);

    expect(pickup).toMatchObject({ arrivedAt: minute(3), departedAt: null });

    const open = await db
      .select({ exitedAt: stopVisits.exitedAt })
      .from(stopVisits)
      .where(eq(stopVisits.stopId, pickupId));

    expect(open).toStrictEqual([{ exitedAt: null }]);
  });

  it("does not detect again a time a broker cleared", async () => {
    const { session, stopIds } = await startedTrip();
    await evaluateAll(session.id);

    await milestones.set(
      session.organizationId,
      session.deliveryId,
      stopIds[0] ?? "",
      "departure",
      null,
      session.driverId
    );

    await evaluateAll(session.id);

    const [pickup] = await stopsOf(session.deliveryId);

    expect(pickup).toMatchObject({ arrivedAt: minute(3), departedAt: null });
  });

  it("shows a visit that late points confirm, with detection off", async () => {
    const scenario = await createGeofenceScenario([PICKUP, DROPOFF]);
    await switchDetectionOff(scenario.session.organizationId);

    const track = pickupTrack();
    const longAgo = new Date(Date.now() - 60 * 60_000);

    // The truck's first minutes at the stop arrive last.
    await insertPoints(
      scenario.session.id,
      track
        .filter(({ sequence }) => !isLate(sequence) && sequence <= 8)
        .map((point) => ({ ...point, receivedAt: longAgo }))
    );

    await evaluateAll(scenario.session.id);

    await insertPoints(
      scenario.session.id,
      track.filter(({ sequence }) => isLate(sequence))
    );

    await db
      .update(deliveryTrackingSessions)
      .set({ geofenceRewindSequence: 2 })
      .where(eq(deliveryTrackingSessions.id, scenario.session.id));

    await evaluateAll(scenario.session.id);

    const activity = await db
      .select({ details: deliveryActivityEvents.details })
      .from(deliveryActivityEvents)
      .where(
        eq(deliveryActivityEvents.deliveryId, scenario.session.deliveryId)
      );

    expect(activity.map(({ details }) => details.kind)).toStrictEqual([
      "stop_visit",
    ]);
  });
});
