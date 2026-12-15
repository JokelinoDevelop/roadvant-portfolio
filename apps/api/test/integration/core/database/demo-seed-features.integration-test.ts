import type { TestingModule } from "@nestjs/testing";
import { ACCESSORIAL_STATUSES } from "@roadvant/shared/accessorials";
import { and, eq, getTableName, gte, is, isNull, max } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";

import * as schema from "@/core/database/schemas";
import {
  customerLocations,
  deliveries,
  deliveryAccessorials,
  deliveryMessageReads,
  deliveryMessages,
  deliveryStops,
  deliveryTrackingLinks,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  driverCancellationEmails,
  driverRequests,
  organizationZones,
  rosterDrivers,
  stopProofFiles,
  stopProofs,
  zoneVisits,
} from "@/core/database/schemas";
import { createSeedActors } from "@/core/database/seed/actors";
import type { SeedActors } from "@/core/database/seed/actors";
import { FLEET_DRIVERS } from "@/core/database/seed/fleet-drivers";
import { seedDeliveries } from "@/core/database/seed/graph";
import { SEED_TRACKING_LINK_TOKEN } from "@/core/database/seed/tracking-links";
import { DeliveryBoardSummaryRepository } from "@/deliveries/delivery/delivery-board-summary.repository";
import { DeliveryListRowsRepository } from "@/deliveries/delivery/delivery-list-rows.repository";
import { DeliveryListRepository } from "@/deliveries/delivery/delivery-list.repository";
import { hashTrackingLinkToken } from "@/deliveries/tracking-links/tracking-link-token";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

const DEMO_PASSWORD = "Roadvant-demo-123!";

/**
 * Tables that hold runtime state rather than product data: auth sessions and
 * verification codes come from signing in, and tracking commands are the
 * phone's idempotency log.
 */
const RUNTIME_ONLY_TABLES = new Set([
  "sessions",
  "verifications",
  "delivery_tracking_commands",
  // Registered by a real phone's app; a seeded token would push to no device.
  "push_tokens",
  // Push attempts exist only once a phone is registered to receive them.
  "notification_deliveries",
  // Built on request in the background; the ZIP lives in object storage.
  "organization_exports",
  // Written only when a route is purged three years after its load closed.
  "delivery_route_summaries",
  // Written only when a client retries a create with an Idempotency-Key.
  "idempotency_keys",
]);

const QUIET_LOCATION_MS = 15 * 60_000;

/** Every schema table, read from the barrel so a new table is covered on its own. */
function schemaTables(): PgTable[] {
  return Object.values(schema).flatMap((value) =>
    is(value, PgTable) ? [value] : []
  );
}

/** The analytics rule: a stop reached after its window closed is late. */
function isLate(stop: { arrivedAt: Date | null; appointmentEnd: Date | null }) {
  return (
    stop.arrivedAt !== null &&
    stop.appointmentEnd !== null &&
    stop.arrivedAt > stop.appointmentEnd
  );
}

/** The ID of a primary-tenant load, by its load number. */
async function primaryDeliveryId(organizationId: string, loadNumber: string) {
  const [row] = await db
    .select({ id: deliveries.id })
    .from(deliveries)
    .where(
      and(
        eq(deliveries.organizationId, organizationId),
        eq(deliveries.loadNumber, loadNumber)
      )
    );

  if (!row) {
    throw new Error(`Seeded delivery ${loadNumber} is missing`);
  }

  return row.id;
}

describe("demo seed feature data (integration)", () => {
  let moduleRef: TestingModule;
  let deliveryList: DeliveryListRepository;
  let boardSummary: DeliveryBoardSummaryRepository;
  let actors: SeedActors;
  let now: Date;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveryListRepository,
      DeliveryListRowsRepository,
      DeliveryBoardSummaryRepository,
    ]);

    deliveryList = moduleRef.get(DeliveryListRepository);
    boardSummary = moduleRef.get(DeliveryBoardSummaryRepository);
    await resetIntegrationDatabase();
    // Needs attention compares with the database clock, so seed at the real time.
    now = new Date();
    actors = await createSeedActors(now, DEMO_PASSWORD);
    await seedDeliveries(actors, now);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("puts rows in every product table", async () => {
    const counts = await Promise.all(
      schemaTables()
        .filter((table) => !RUNTIME_ONLY_TABLES.has(getTableName(table)))
        .map(async (table) => ({
          table: getTableName(table),
          rows: await db.$count(table),
        }))
    );

    expect(counts.filter(({ rows }) => rows === 0)).toEqual([]);
  });

  it("links every planned stop to a saved location of the load's own customer", async () => {
    const rows = await db
      .select({
        stopCustomer: deliveries.customerId,
        locationCustomer: customerLocations.customerId,
      })
      .from(deliveryStops)
      .innerJoin(deliveries, eq(deliveries.id, deliveryStops.deliveryId))
      .innerJoin(
        customerLocations,
        eq(customerLocations.id, deliveryStops.customerLocationId)
      );

    expect(rows.length).toBeGreaterThan(0);

    expect(rows.every((row) => row.stopCustomer === row.locationCustomer)).toBe(
      true
    );
  });

  it("keeps one open session per driver, live on CRF-10484 and quiet on CRF-10542", async () => {
    const sessions = await db.select().from(deliveryTrackingSessions);
    const openSessions = sessions.filter((session) => session.endedAt === null);

    expect(new Set(openSessions.map((session) => session.driverId)).size).toBe(
      openSessions.length
    );

    const lastFix = async (loadNumber: string) => {
      const id = await primaryDeliveryId(
        actors.organizations.primary,
        loadNumber
      );

      const session = openSessions.find((row) => row.deliveryId === id);

      if (!session) {
        throw new Error(`${loadNumber} has no open tracking session`);
      }

      const points = await db
        .select()
        .from(deliveryTrackingPoints)
        .where(eq(deliveryTrackingPoints.sessionId, session.id));

      return {
        session,
        latest: Math.max(...points.map((point) => point.capturedAt.getTime())),
      };
    };

    const live = await lastFix("CRF-10484");
    const quiet = await lastFix("CRF-10542");

    expect(now.getTime() - live.latest).toBeLessThan(QUIET_LOCATION_MS);
    expect(live.session.remainingDistanceMeters).toBeGreaterThan(0);
    expect(now.getTime() - quiet.latest).toBeGreaterThan(QUIET_LOCATION_MS);
    expect(quiet.session.unmarkedVisitStopId).not.toBeNull();
  });

  it("has a busy day of trucks reporting now along their lanes", async () => {
    const latestFixes = await db
      .select({
        organizationId: deliveryTrackingSessions.organizationId,
        latest: max(deliveryTrackingPoints.capturedAt),
      })
      .from(deliveryTrackingSessions)
      .innerJoin(
        deliveryTrackingPoints,
        eq(deliveryTrackingPoints.sessionId, deliveryTrackingSessions.id)
      )
      .where(isNull(deliveryTrackingSessions.endedAt))
      .groupBy(deliveryTrackingSessions.id);

    const reportingNow = latestFixes.filter(
      ({ latest }) => latest && now.getTime() - latest.getTime() < 10 * 60_000
    );

    expect(reportingNow.length).toBeGreaterThanOrEqual(15);

    expect(
      reportingNow.every(
        ({ organizationId }) => organizationId === actors.organizations.primary
      )
    ).toBe(true);

    const board = await boardSummary.summary(
      actors.organizations.primary,
      actors.dispatcher.id,
      ALL_CUSTOMERS_SCOPE
    );

    expect(board.stages.atPickup).toBeGreaterThan(0);
    expect(board.stages.inTransit).toBeGreaterThan(0);
    expect(board.onSite.count).toBeGreaterThan(0);
    expect(board.late.count).toBeGreaterThan(0);
    expect(board.atRisk).toBeGreaterThan(0);

    // Late by minutes or hours, never by days.
    expect(board.late.longestMinutes).toBeLessThan(24 * 60);
  });

  it("places every stop the geocoder resolved, and keeps the busy day to the primary organization", async () => {
    const stops = await db
      .select({
        latitude: deliveryStops.latitude,
        geocodeStatus: deliveryStops.geocodeStatus,
      })
      .from(deliveryStops);

    expect(
      stops.filter(
        (stop) => stop.geocodeStatus === "resolved" && stop.latitude === null
      )
    ).toEqual([]);

    const secondaryBusyDay = await db
      .select({ loadNumber: deliveries.loadNumber })
      .from(deliveries)
      .where(eq(deliveries.organizationId, actors.organizations.secondary));

    expect(
      secondaryBusyDay.filter(({ loadNumber }) =>
        loadNumber.startsWith("CRF-106")
      )
    ).toEqual([]);
  });

  it("names a roster driver on every pending busy-day offer", async () => {
    const page = await deliveryList.list(
      actors.organizations.primary,
      actors.dispatcher.id,
      ALL_CUSTOMERS_SCOPE,
      { page: 1, pageSize: 100, sort: "desc", sortBy: "updatedAt" }
    );

    const pendingOffers = page.data.filter(
      (row) =>
        row.loadNumber.startsWith("CRF-106") &&
        row.currentRequest?.state === "pending"
    );

    expect(pendingOffers.length).toBeGreaterThan(0);

    expect(
      pendingOffers.every((row) => row.currentRequest?.rosterDriverName)
    ).toBe(true);

    const secondaryRoster = await db
      .select({ email: rosterDrivers.email })
      .from(rosterDrivers)
      .where(eq(rosterDrivers.organizationId, actors.organizations.secondary));

    expect(
      secondaryRoster.some(({ email }) =>
        email.endsWith("@cedarridgefreight.test")
      )
    ).toBe(false);
  });

  it("records breaks at the lane rest stops, one still under way", async () => {
    const visits = await db
      .select({
        kind: organizationZones.kind,
        exitedAt: zoneVisits.exitedAt,
        zoneOrganization: organizationZones.organizationId,
        visitOrganization: zoneVisits.organizationId,
      })
      .from(zoneVisits)
      .innerJoin(
        organizationZones,
        eq(organizationZones.id, zoneVisits.zoneId)
      );

    const restStops = visits.filter(({ kind }) => kind === "rest_area");

    expect(restStops.length).toBeGreaterThan(1);
    expect(restStops.some(({ exitedAt }) => exitedAt === null)).toBe(true);

    expect(
      visits.every(
        ({ zoneOrganization, visitOrganization }) =>
          zoneOrganization === visitOrganization
      )
    ).toBe(true);
  });

  it("never has one driver tracking two runs at the same time", async () => {
    const sessions = await db.select().from(deliveryTrackingSessions);

    const endOf = (session: (typeof sessions)[number]) =>
      (session.endedAt ?? now).getTime();

    const overlapping = sessions.filter((session) =>
      sessions.some(
        (other) =>
          other.id !== session.id &&
          other.driverId === session.driverId &&
          other.serverStartedAt.getTime() < endOf(session) &&
          session.serverStartedAt.getTime() < endOf(other)
      )
    );

    expect(overlapping).toEqual([]);
  });

  it("serves the printed demo tracking link for CRF-10484", async () => {
    const [link] = await db
      .select()
      .from(deliveryTrackingLinks)
      .where(
        eq(
          deliveryTrackingLinks.tokenHash,
          hashTrackingLinkToken(SEED_TRACKING_LINK_TOKEN)
        )
      );

    expect(link?.deliveryId).toBe(
      await primaryDeliveryId(actors.organizations.primary, "CRF-10484")
    );

    expect(link?.revokedAt).toBeNull();
  });

  it("records proof and receipts under the assignment of the driver who captured them", async () => {
    const [proofs, files, requests] = await Promise.all([
      db.select().from(stopProofs),
      db.select().from(stopProofFiles),
      db.select().from(driverRequests),
    ]);

    const requestById = new Map(
      requests.map((request) => [request.id, request])
    );

    expect(
      proofs.every(
        (proof) =>
          requestById.get(proof.requestId)?.matchedUserId === proof.capturedBy
      )
    ).toBe(true);

    expect(
      files.every(
        (file) =>
          requestById.get(file.requestId)?.matchedUserId === file.uploadedBy
      )
    ).toBe(true);

    const lumpers = await db
      .select({ kind: stopProofFiles.kind })
      .from(deliveryAccessorials)
      .innerJoin(
        stopProofFiles,
        eq(stopProofFiles.id, deliveryAccessorials.receiptFileId)
      );

    expect(lumpers.length).toBeGreaterThan(0);
    expect(lumpers.every(({ kind }) => kind === "lumper_receipt")).toBe(true);
  });

  it("gives the last ninety days a mixed on-time record, with late stops for every fleet driver", async () => {
    const stops = await db
      .select({
        type: deliveryStops.type,
        arrivedAt: deliveryStops.arrivedAt,
        appointmentEnd: deliveryStops.appointmentEnd,
        driverEmail: driverRequests.email,
      })
      .from(deliveryStops)
      .innerJoin(deliveries, eq(deliveries.id, deliveryStops.deliveryId))
      .innerJoin(
        driverRequests,
        and(
          eq(driverRequests.deliveryId, deliveries.id),
          eq(driverRequests.state, "accepted")
        )
      )
      .where(
        and(
          eq(deliveries.organizationId, actors.organizations.primary),
          eq(deliveries.status, "completed"),
          gte(deliveries.completedAt, new Date(now.getTime() - 90 * 86_400_000))
        )
      );

    for (const type of ["pickup", "dropoff"] as const) {
      const ofType = stops.filter((stop) => stop.type === type);

      const onTimeRate =
        ofType.filter((stop) => !isLate(stop)).length / ofType.length;

      expect(onTimeRate, type).toBeGreaterThanOrEqual(0.85);
      expect(onTimeRate, type).toBeLessThanOrEqual(0.95);
    }

    for (const driver of Object.values(FLEET_DRIVERS)) {
      const driven = stops.filter((stop) => stop.driverEmail === driver.email);
      const late = driven.filter(isLate).length;

      expect(late, driver.name).toBeGreaterThan(0);
      expect(driven.length - late, driver.name).toBeGreaterThan(late);
    }
  });

  it("covers every accessorial settlement state", async () => {
    const charges = await db
      .select({ status: deliveryAccessorials.status })
      .from(deliveryAccessorials);

    expect(new Set(charges.map(({ status }) => status))).toEqual(
      new Set(ACCESSORIAL_STATUSES)
    );
  });

  it("keeps chat read markers on their own thread", async () => {
    const rows = await db
      .select({
        readDelivery: deliveryMessageReads.deliveryId,
        messageDelivery: deliveryMessages.deliveryId,
      })
      .from(deliveryMessageReads)
      .innerJoin(
        deliveryMessages,
        eq(deliveryMessages.id, deliveryMessageReads.lastReadMessageId)
      );

    expect(rows.length).toBeGreaterThan(0);

    expect(rows.every((row) => row.readDelivery === row.messageDelivery)).toBe(
      true
    );
  });

  it("emails the broker once per driver give-back, with one sent and one failed", async () => {
    const rows = await db
      .select({
        status: driverCancellationEmails.status,
        requestState: driverRequests.state,
        recipientId: driverCancellationEmails.recipientId,
        senderId: driverRequests.senderId,
        deliveryStatus: deliveries.status,
      })
      .from(driverCancellationEmails)
      .innerJoin(
        driverRequests,
        eq(driverRequests.id, driverCancellationEmails.requestId)
      )
      .innerJoin(deliveries, eq(deliveries.id, driverRequests.deliveryId));

    expect(rows.map((row) => row.status).toSorted()).toEqual([
      "failed",
      "sent",
    ]);

    for (const row of rows) {
      expect(row).toMatchObject({
        requestState: "cancelled",
        deliveryStatus: "awaiting_driver",
        recipientId: row.senderId,
      });
    }
  });

  it("raises the intended Needs attention reasons for the broker", async () => {
    // One page holds every primary load, the ninety days of history included.
    const page = await deliveryList.list(
      actors.organizations.primary,
      actors.broker.id,
      ALL_CUSTOMERS_SCOPE,
      { page: 1, pageSize: 1000, sort: "desc", sortBy: "updatedAt" }
    );

    const reasonsFor = (loadNumber: string) =>
      page.data
        .find((row) => row.loadNumber === loadNumber)
        ?.attentionReasons.map(({ kind }) => kind) ?? [];

    expect(reasonsFor("CRF-10542")).toContain("no_location");
    expect(reasonsFor("CRF-10484")).toContain("unread_messages");
    expect(reasonsFor("CRF-10484")).not.toContain("no_location");
    expect(reasonsFor("CRF-10543")).toContain("missing_proof_of_delivery");
    expect(reasonsFor("CRF-10307")).toContain("missing_proof_of_delivery");
    expect(reasonsFor("CRF-10302")).not.toContain("missing_proof_of_delivery");
    expect(reasonsFor("CRF-10485")).toContain("detention_to_review");

    // Older history is settled, so its detention does not crowd the list.
    expect(
      page.data
        .filter((row) =>
          row.attentionReasons.some(
            ({ kind }) => kind === "detention_to_review"
          )
        )
        .map((row) => row.loadNumber)
    ).toEqual(["CRF-10485"]);

    expect(reasonsFor("CRF-10479")).toContain("no_driver");
  });
});
