import type { TestingModule } from "@nestjs/testing";
import { and, eq } from "drizzle-orm";

import {
  deliveryStops,
  deliveryTrackingLinks,
  driverRequests,
  notifications,
  organizations,
  trackingLinkApproachEmails,
} from "@/core/database/schemas";
import { ApproachAlertsRepository } from "@/deliveries/approach/approach-alerts.repository";
import { ApproachAlertsService } from "@/deliveries/approach/approach-alerts.service";
import { ApproachEmailQueue } from "@/deliveries/approach/approach-email.queue";
import { DeliveryTransactionsService } from "@/deliveries/delivery/delivery-transactions.service";
import { StopVisitsService } from "@/deliveries/geofencing/stop-visits.service";
import { StopWarningsService } from "@/deliveries/geofencing/stop-warnings.service";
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
  GEOFENCE_ENGINE_PROVIDERS,
  insertPoints,
  offset,
  SESSION_START,
  visitTrack,
} from "./geofencing.fixtures";
import type { Place } from "./geofencing.fixtures";

const FIRST: Place = { latitude: 41.9981, longitude: 21.4254 };
const SECOND: Place = { latitude: 41.1172, longitude: 20.8016 };

function kindsOf(organizationId: string) {
  return db
    .select({ kind: notifications.kind })
    .from(notifications)
    .where(eq(notifications.organizationId, organizationId))
    .then((rows) => rows.map(({ kind }) => kind));
}

async function stopRow(stopId: string) {
  const [stop] = await db
    .select()
    .from(deliveryStops)
    .where(eq(deliveryStops.id, stopId));

  return stop;
}

describe("geofence alerts and warnings (integration)", () => {
  let moduleRef: TestingModule;
  let approach: ApproachAlertsService;
  let milestones: MilestonesService;
  let warnings: StopWarningsService;
  let transactions: DeliveryTransactionsService;
  let engine: StopVisitsService;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      ...GEOFENCE_ENGINE_PROVIDERS,
      ApproachAlertsService,
      ApproachAlertsRepository,
      // The email worker runs on a queue; scheduling it is outside this boundary.
      { provide: ApproachEmailQueue, useValue: { schedulePending: vi.fn() } },
    ]);

    approach = moduleRef.get(ApproachAlertsService);
    milestones = moduleRef.get(MilestonesService);
    warnings = moduleRef.get(StopWarningsService);
    transactions = moduleRef.get(DeliveryTransactionsService);
    engine = moduleRef.get(StopVisitsService);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  /** A started trip with a separate driver and an owner who receives notifications. */
  async function startedTrip() {
    const scenario = await createGeofenceScenario(
      [FIRST, SECOND],
      await createDriverUser()
    );

    const [request] = await db
      .update(driverRequests)
      .set({ startedAt: new Date(SESSION_START) })
      .where(eq(driverRequests.id, scenario.session.requestId))
      .returning({ senderId: driverRequests.senderId });

    await addOwnerMembership(
      scenario.session.organizationId,
      request?.senderId ?? ""
    );

    return scenario;
  }

  describe("approach alerts", () => {
    it("notifies once per stop below 30 minutes and emails emailed links when opted in", async () => {
      const { session, stopIds } = await startedTrip();
      const firstStop = stopIds[0] ?? "";

      await db
        .update(organizations)
        .set({ approachEmailsEnabled: true })
        .where(eq(organizations.id, session.organizationId));

      await db.insert(deliveryTrackingLinks).values([
        {
          organizationId: session.organizationId,
          deliveryId: session.deliveryId,
          tokenHash: "emailed",
          recipientEmail: "receiver@shipper.test",
          createdBy: session.driverId,
        },
        {
          organizationId: session.organizationId,
          deliveryId: session.deliveryId,
          tokenHash: "copied",
          createdBy: session.driverId,
        },
      ]);

      // Far away: nothing yet. Then two refreshes below the threshold.
      await approach.afterRouteStored(session.deliveryId, firstStop, 3600);
      await approach.afterRouteStored(session.deliveryId, firstStop, 1500);
      await approach.afterRouteStored(session.deliveryId, firstStop, 900);

      expect(await kindsOf(session.organizationId)).toStrictEqual([
        "approaching_stop",
      ]);

      const emails = await db.select().from(trackingLinkApproachEmails);

      expect(emails).toHaveLength(1);
      expect(emails[0]).toMatchObject({ stopId: firstStop, status: "pending" });
    });

    it("stays quiet for an arrived stop and queues no email when the organization did not opt in", async () => {
      const { session, stopIds } = await startedTrip();

      await approach.afterRouteStored(
        session.deliveryId,
        stopIds[1] ?? "",
        600
      );

      expect(await db.$count(trackingLinkApproachEmails)).toBe(0);

      await db
        .update(deliveryStops)
        .set({ arrivedAt: new Date(), arrivalSource: "broker" })
        .where(eq(deliveryStops.id, stopIds[0] ?? ""));

      await approach.afterRouteStored(
        session.deliveryId,
        stopIds[0] ?? "",
        600
      );

      expect(await kindsOf(session.organizationId)).toStrictEqual([
        "approaching_stop",
      ]);
    });
  });

  describe("arrival tapped far from the stop", () => {
    async function tapArrival(
      scenario: Awaited<ReturnType<typeof startedTrip>>
    ) {
      const { session, stopIds } = scenario;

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
    }

    /** A point captured just now, `meters` north of the first stop. */
    async function truckAt(sessionId: string, meters: number) {
      const place = offset(FIRST, meters);

      await insertPoints(sessionId, [
        {
          ...place,
          sequence: 0,
          minute: (Date.now() - SESSION_START) / 60_000,
        },
      ]);
    }

    it("flags and notifies a tap 5 km away, still recording the arrival", async () => {
      const scenario = await startedTrip();
      await truckAt(scenario.session.id, 5000);

      await tapArrival(scenario);

      const stop = await stopRow(scenario.stopIds[0] ?? "");

      expect(stop?.arrivedAt).not.toBeNull();
      expect(stop?.arrivalFarFromStopAt).not.toBeNull();

      expect(await kindsOf(scenario.session.organizationId)).toContain(
        "arrival_far_from_stop"
      );
    });

    it("does not flag a tap at the stop", async () => {
      const scenario = await startedTrip();
      await truckAt(scenario.session.id, 50);

      await tapArrival(scenario);

      const stop = await stopRow(scenario.stopIds[0] ?? "");

      expect(stop?.arrivalFarFromStopAt).toBeNull();
    });

    it("clears when the broker corrects the arrival or dismisses the warning", async () => {
      const scenario = await startedTrip();
      const { session, stopIds } = scenario;
      await truckAt(session.id, 5000);
      await tapArrival(scenario);

      await milestones.set(
        session.organizationId,
        session.deliveryId,
        stopIds[0] ?? "",
        "arrival",
        new Date(Date.now() - 60_000).toISOString(),
        session.driverId
      );

      const corrected = await stopRow(stopIds[0] ?? "");

      expect(corrected?.arrivalFarFromStopAt).toBeNull();

      await db
        .update(deliveryStops)
        .set({
          arrivalFarFromStopAt: new Date(),
          visitedOutOfOrderAt: new Date(),
        })
        .where(eq(deliveryStops.id, stopIds[1] ?? ""));

      await warnings.dismiss(
        session.organizationId,
        session.deliveryId,
        stopIds[1] ?? ""
      );

      expect(await stopRow(stopIds[1] ?? "")).toMatchObject({
        arrivalFarFromStopAt: null,
        visitedOutOfOrderAt: null,
      });
    });
  });

  it("flags a stop visited while another was next, once", async () => {
    const { session, stopIds } = await startedTrip();

    await insertPoints(
      session.id,
      visitTrack(SECOND, { startMinute: 1, firstSequence: 0, stayMinutes: 20 })
    );

    await engine.evaluateNextPage(session.id);

    const [first, second] = await Promise.all([
      stopRow(stopIds[0] ?? ""),
      stopRow(stopIds[1] ?? ""),
    ]);

    expect(first?.visitedOutOfOrderAt).toBeNull();
    expect(second?.arrivedAt).toBeNull();
    expect(second?.visitedOutOfOrderAt).not.toBeNull();

    const flaggedAt = second?.visitedOutOfOrderAt;
    await engine.evaluateNextPage(session.id);

    const [again] = await db
      .select({ at: deliveryStops.visitedOutOfOrderAt })
      .from(deliveryStops)
      .where(and(eq(deliveryStops.id, stopIds[1] ?? "")));

    expect(again?.at).toStrictEqual(flaggedAt);
  });
});
