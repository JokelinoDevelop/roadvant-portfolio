import type { TestingModule } from "@nestjs/testing";
import { asc, eq } from "drizzle-orm";

import { geographyFromGeoJson } from "@/core/database/geography";
import {
  deliveryTrackingSessions,
  driverRequests,
  notifications,
  organizationZones,
  zoneVisits,
} from "@/core/database/schemas";
import type { OrganizationZone } from "@/core/database/schemas";
import { DeliveryListRowsRepository } from "@/deliveries/delivery/delivery-list-rows.repository";
import { DeliveryListRepository } from "@/deliveries/delivery/delivery-list.repository";
import { StopVisitsService } from "@/deliveries/geofencing/stop-visits.service";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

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
} from "./geofencing.fixtures";
import type { Place, PointSpec } from "./geofencing.fixtures";

const STOP: Place = { latitude: 41.1172, longitude: 20.8016 };
const YARD: Place = { latitude: 41.9981, longitude: 21.4254 };

type ZoneSpec = Partial<
  Pick<
    OrganizationZone,
    "kind" | "notifyOnEnter" | "notifyOnExit" | "archivedAt"
  >
> & { center?: Place; outline?: Place[] };

async function createZone(
  session: { organizationId: string; driverId: string },
  spec: ZoneSpec = {}
) {
  const center = spec.center ?? YARD;
  const ring = spec.outline?.map((place) => [place.longitude, place.latitude]);

  const [zone] = await db
    .insert(organizationZones)
    .values({
      organizationId: session.organizationId,
      createdBy: session.driverId,
      name: "Yard",
      kind: spec.kind ?? "yard",
      ...center,
      ...(ring
        ? {
            arrivalOutline: geographyFromGeoJson({
              type: "Polygon",
              coordinates: [[...ring, ring[0] ?? []]],
            }),
          }
        : { arrivalRadiusMeters: 200 }),
      notifyOnEnter: spec.notifyOnEnter ?? false,
      notifyOnExit: spec.notifyOnExit ?? false,
      archivedAt: spec.archivedAt ?? null,
    })
    .returning({ id: organizationZones.id });

  return zone?.id ?? "";
}

/** In the zone for `stayMinutes` (one fix a minute), then away. */
function zoneTrack(place: Place, stayMinutes: number): PointSpec[] {
  const stay = Array.from({ length: stayMinutes + 1 }, () => place);

  const leave = [
    offset(place, -1500),
    offset(place, -3000),
    offset(place, -4500),
  ];

  return [offset(place, 3000), ...stay, ...leave].map((point, index) => ({
    ...point,
    sequence: index,
    minute: index + 1,
  }));
}

function zoneVisitsOf(deliveryId: string) {
  return db
    .select({
      zoneId: zoneVisits.zoneId,
      enteredAt: zoneVisits.enteredAt,
      confirmedAt: zoneVisits.confirmedAt,
      exitedAt: zoneVisits.exitedAt,
    })
    .from(zoneVisits)
    .where(eq(zoneVisits.deliveryId, deliveryId))
    .orderBy(asc(zoneVisits.enteredAt));
}

function notificationKinds(organizationId: string) {
  return db
    .select({ kind: notifications.kind })
    .from(notifications)
    .where(eq(notifications.organizationId, organizationId))
    .then((rows) => rows.map(({ kind }) => kind).toSorted());
}

describe("company zone visits (integration)", () => {
  let moduleRef: TestingModule;
  let engine: StopVisitsService;
  let list: DeliveryListRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      ...GEOFENCE_ENGINE_PROVIDERS,
      DeliveryListRepository,
      DeliveryListRowsRepository,
    ]);

    engine = moduleRef.get(StopVisitsService);
    list = moduleRef.get(DeliveryListRepository);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  /** A delivery whose stop is far from the yard, with an owner who gets told. */
  async function trip() {
    const scenario = await createGeofenceScenario(
      [STOP],
      await createDriverUser()
    );

    const [request] = await db
      .select({ senderId: driverRequests.senderId })
      .from(driverRequests)
      .where(eq(driverRequests.id, scenario.session.requestId));

    await addOwnerMembership(
      scenario.session.organizationId,
      request?.senderId ?? ""
    );

    return { ...scenario, ownerId: request?.senderId ?? "" };
  }

  it("records a minute's stay as a visit and tells the broker only what the zone asks for, once", async () => {
    const { session } = await trip();

    const zoneId = await createZone(session, {
      notifyOnEnter: false,
      notifyOnExit: true,
    });

    // Two minutes inside: too short for a stop arrival, enough for a zone.
    await insertPoints(session.id, zoneTrack(YARD, 2));
    await engine.evaluateNextPage(session.id);
    await engine.evaluateNextPage(session.id);

    expect(await zoneVisitsOf(session.deliveryId)).toStrictEqual([
      {
        zoneId,
        enteredAt: new Date(SESSION_START + 2 * 60_000),
        confirmedAt: new Date(SESSION_START + 3 * 60_000),
        exitedAt: new Date(SESSION_START + 4 * 60_000),
      },
    ]);

    expect(await notificationKinds(session.organizationId)).toStrictEqual([
      "zone_exited",
    ]);
  });

  it("never matches another organization's zones or archived ones", async () => {
    const { session } = await trip();
    const other = await createGeofenceScenario([STOP]);

    await createZone(other.session, { notifyOnEnter: true });

    await createZone(session, {
      notifyOnEnter: true,
      archivedAt: new Date(),
    });

    await insertPoints(session.id, zoneTrack(YARD, 5));
    await engine.evaluateNextPage(session.id);

    expect(await zoneVisitsOf(session.deliveryId)).toStrictEqual([]);
    expect(await notificationKinds(session.organizationId)).toStrictEqual([]);
  });

  it("finds a truck at the far end of a long outline, kilometers from its center", async () => {
    const { session } = await trip();
    const farEnd = offset(YARD, 0, 15_000);

    const zoneId = await createZone(session, {
      outline: [
        offset(YARD, -50, -100),
        offset(YARD, -50, 15_100),
        offset(YARD, 50, 15_100),
        offset(YARD, 50, -100),
      ],
    });

    await insertPoints(session.id, zoneTrack(farEnd, 3));
    await engine.evaluateNextPage(session.id);

    expect(await zoneVisitsOf(session.deliveryId)).toMatchObject([{ zoneId }]);
  });

  it("needs attention while the truck is in a restricted zone, until it leaves or tracking ends", async () => {
    const { session, ownerId } = await trip();
    await createZone(session, { kind: "restricted" });

    const restricted = async () => {
      const page = await list.list(
        session.organizationId,
        ownerId,
        ALL_CUSTOMERS_SCOPE,
        {
          page: 1,
          pageSize: 50,
          sort: "desc",
          sortBy: "updatedAt",
          view: "attention",
        }
      );

      return (
        page.data
          .find(({ id }) => id === session.deliveryId)
          ?.attentionReasons.some(
            ({ kind }) => kind === "inside_restricted_zone"
          ) ?? false
      );
    };

    // Still inside: the stay is confirmed and open.
    await insertPoints(session.id, zoneTrack(YARD, 3).slice(0, 5));
    await engine.evaluateNextPage(session.id);

    expect(await restricted()).toBe(true);

    await db
      .update(deliveryTrackingSessions)
      .set({ endedAt: new Date(), endReason: "driver_stop" })
      .where(eq(deliveryTrackingSessions.id, session.id));

    expect(await restricted()).toBe(false);
  });

  it("tells nobody the truck left when its zone is archived while it is inside", async () => {
    const { session } = await trip();
    const zoneId = await createZone(session, { notifyOnExit: true });

    await insertPoints(session.id, zoneTrack(YARD, 6).slice(0, 5));
    await engine.evaluateNextPage(session.id);

    await db
      .update(organizationZones)
      .set({ archivedAt: new Date() })
      .where(eq(organizationZones.id, zoneId));

    await insertPoints(
      session.id,
      [5, 6, 7, 8].map((sequence) => ({
        ...YARD,
        sequence,
        minute: sequence + 1,
      }))
    );

    await engine.evaluateNextPage(session.id);

    expect(await zoneVisitsOf(session.deliveryId)).toMatchObject([
      { zoneId, exitedAt: null },
    ]);

    expect(await notificationKinds(session.organizationId)).toStrictEqual([]);
  });
});
