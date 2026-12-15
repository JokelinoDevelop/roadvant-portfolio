import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { and, eq } from "drizzle-orm";

import { geographyPoint } from "@/core/database/geography";
import type { Delivery } from "@/core/database/schemas";
import {
  deliveries,
  deliveryStops,
  deliveryTrackingSessions,
  driverRequests,
  rosterDrivers,
  users,
} from "@/core/database/schemas";
import { REDIS_CONNECTION } from "@/core/redis/redis.provider";
import { RoutingClient } from "@/deliveries/routing/routing.client";
import { CandidateRoutingService } from "@/roster-drivers/candidates/candidate-routing.service";
import { RosterDriverCandidatesRepository } from "@/roster-drivers/candidates/roster-driver-candidates.repository";
import { RosterDriverCandidatesService } from "@/roster-drivers/candidates/roster-driver-candidates.service";
import { CandidatePickupDeliveryNotFoundException } from "@/roster-drivers/roster-driver.exceptions";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

type Owner = Awaited<ReturnType<typeof createIntegrationDeliveryOrganization>>;

type Place = { latitude: number; longitude: number };

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const COLUMBUS: Place = { latitude: 39.9612, longitude: -82.9988 };
const SPRINGFIELD: Place = { latitude: 39.9242, longitude: -83.8088 };
const DAYTON: Place = { latitude: 39.7589, longitude: -84.1916 };
const CINCINNATI: Place = { latitude: 39.1031, longitude: -84.512 };
const CHICAGO: Place = { latitude: 41.8781, longitude: -87.6298 };

const fromNow = (ms: number) => new Date(Date.now() + ms);

async function createRosterDriver(
  owner: Owner,
  name: string,
  fields: Partial<typeof rosterDrivers.$inferInsert> = {}
) {
  const [driver] = await db
    .insert(rosterDrivers)
    .values({
      organizationId: owner.organizationId,
      createdBy: owner.userId,
      name,
      email: `${randomUUID()}@roster.test`,
      ...fields,
    })
    .returning();

  if (!driver) {
    throw new Error("Roster driver fixture was not created");
  }

  return driver;
}

function homeBaseAt(place: Place, city: string) {
  return {
    homeCity: city,
    homeRegion: "OH",
    homeCountry: "US",
    homeLatitude: place.latitude,
    homeLongitude: place.longitude,
    homeGeocodeStatus: "resolved" as const,
  };
}

type StopSpec = {
  place: Place | null;
  city: string;
  appointmentStart?: Date;
  appointmentEnd?: Date;
  departedAt?: Date;
  archivedAt?: Date;
};

/** A load run by `rosterDriverId` with stops in plan order (the first a pickup). */
async function createLoad(
  owner: Owner,
  rosterDriverId: string | null,
  status: Delivery["status"],
  stops: StopSpec[],
  completedAt: Date | null = null
) {
  const [delivery] = await db
    .insert(deliveries)
    .values({
      organizationId: owner.organizationId,
      customerId: owner.customerId,
      createdBy: owner.userId,
      loadNumber: `LOAD-${randomUUID().slice(0, 8)}`,
      rosterDriverId,
      status,
      completedAt,
    })
    .returning();

  if (!delivery) {
    throw new Error("Delivery fixture was not created");
  }

  await db.insert(deliveryStops).values(
    stops.map((stop, position) => ({
      deliveryId: delivery.id,
      position,
      type: position === 0 ? ("pickup" as const) : ("dropoff" as const),
      city: stop.city,
      region: "OH",
      timeZone: "America/New_York",
      latitude: stop.place?.latitude ?? null,
      longitude: stop.place?.longitude ?? null,
      geocodeStatus: stop.place
        ? ("resolved" as const)
        : ("unresolved" as const),
      appointmentStart: stop.appointmentStart ?? null,
      appointmentEnd: stop.appointmentEnd ?? null,
      arrivedAt: stop.departedAt ?? null,
      departedAt: stop.departedAt ?? null,
      archivedAt: stop.archivedAt ?? null,
    }))
  );

  return delivery;
}

/** The driver accepted the load and is tracking live at `position`. */
async function acceptAndTrack(
  owner: Owner,
  deliveryId: string,
  position: Place
) {
  const id = randomUUID();

  const [account] = await db
    .insert(users)
    .values({ email: `${id}@roster.test`, name: "Driver account" })
    .returning({ id: users.id });

  if (!account) {
    throw new Error("Driver fixture was not created");
  }

  const [request] = await db
    .insert(driverRequests)
    .values({
      acceptedAt: new Date(),
      acceptedBy: account.id,
      deliveryId,
      email: `${id}@roster.test`,
      matchedUserId: account.id,
      senderId: owner.userId,
      sentAt: fromNow(-2 * HOUR_MS),
      state: "accepted",
    })
    .returning();

  if (!request) {
    throw new Error("Request fixture was not created");
  }

  await db.insert(deliveryTrackingSessions).values({
    id,
    organizationId: owner.organizationId,
    deliveryId,
    requestId: request.id,
    driverId: account.id,
    installationId: randomUUID(),
    serverStartedAt: fromNow(-HOUR_MS),
    clientStartedAt: fromNow(-HOUR_MS),
    lastPosition: geographyPoint(position.latitude, position.longitude),
    lastPositionAt: fromNow(-60_000),
  });
}

describe("roster driver candidates (integration)", () => {
  let moduleRef: TestingModule;
  let candidates: RosterDriverCandidatesService;

  const drivingDurationsTo = vi.fn<RoutingClient["drivingDurationsTo"]>();

  const redis = {
    mget: vi.fn((...keys: string[]) => Promise.resolve(keys.map(() => null))),
    incr: vi.fn(() => Promise.resolve(1)),
    expire: vi.fn(() => Promise.resolve(1)),
    pipeline: vi.fn(() => ({
      set: vi.fn(),
      exec: vi.fn(() => Promise.resolve([])),
    })),
  };

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      RosterDriverCandidatesService,
      RosterDriverCandidatesRepository,
      CandidateRoutingService,
      {
        provide: RoutingClient,
        useValue: { isConfigured: () => true, drivingDurationsTo },
      },
      { provide: REDIS_CONNECTION, useValue: redis },
    ]);

    candidates = moduleRef.get(RosterDriverCandidatesService);
  });

  beforeEach(async () => {
    drivingDurationsTo.mockReset();
    drivingDurationsTo.mockRejectedValue(new Error("routing is down"));
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  /** One organization with a driver for each origin rule and a pickup in Columbus. */
  async function seedRoster() {
    const owner = await createIntegrationDeliveryOrganization();

    const recentDrop = await createRosterDriver(owner, "Recent drop Dayton");

    await createLoad(
      owner,
      recentDrop.id,
      "completed",
      [
        { place: CHICAGO, city: "Chicago", departedAt: fromNow(-2 * DAY_MS) },
        { place: DAYTON, city: "Dayton", departedAt: fromNow(-DAY_MS) },
      ],
      fromNow(-DAY_MS)
    );

    const far = await createRosterDriver(owner, "Far Chicago");

    await createLoad(
      owner,
      far.id,
      "completed",
      [
        { place: COLUMBUS, city: "Columbus" },
        { place: CHICAGO, city: "Chicago" },
      ],
      fromNow(-2 * DAY_MS)
    );

    const finishing = await createRosterDriver(owner, "Finishing Springfield");

    const currentLoad = await createLoad(owner, finishing.id, "active", [
      { place: CINCINNATI, city: "Cincinnati", departedAt: fromNow(-HOUR_MS) },
      {
        place: SPRINGFIELD,
        city: "Springfield",
        appointmentEnd: fromNow(HOUR_MS),
      },
    ]);

    await acceptAndTrack(owner, currentLoad.id, DAYTON);

    const historyAndHome = await createRosterDriver(
      owner,
      "History beats home",
      homeBaseAt(CHICAGO, "Chicago")
    );

    await createLoad(
      owner,
      historyAndHome.id,
      "completed",
      [
        { place: CHICAGO, city: "Chicago" },
        { place: CINCINNATI, city: "Cincinnati" },
        // An archived stop is not the final stop.
        { place: CHICAGO, city: "Chicago", archivedAt: new Date() },
      ],
      fromNow(-3 * DAY_MS)
    );

    const stale = await createRosterDriver(
      owner,
      "Stale drop home Cincinnati",
      homeBaseAt(CINCINNATI, "Cincinnati")
    );

    await createLoad(
      owner,
      stale.id,
      "completed",
      [
        { place: CHICAGO, city: "Chicago" },
        { place: COLUMBUS, city: "Columbus" },
      ],
      fromNow(-6 * DAY_MS)
    );

    const unplaced = await createRosterDriver(owner, "On load unplaced end");

    await createLoad(owner, unplaced.id, "active", [
      { place: COLUMBUS, city: "Columbus" },
      { place: null, city: "Somewhere" },
    ]);

    await createRosterDriver(owner, "Nowhere");

    await createRosterDriver(owner, "Archived", {
      archivedAt: new Date(),
      ...homeBaseAt(COLUMBUS, "Columbus"),
    });

    const pickupLoad = await createLoad(owner, null, "draft", [
      {
        place: COLUMBUS,
        city: "Columbus",
        appointmentStart: fromNow(4 * HOUR_MS),
        appointmentEnd: fromNow(6 * HOUR_MS),
      },
      { place: CHICAGO, city: "Chicago" },
    ]);

    return { owner, pickupLoad };
  }

  it("ranks every current driver from the right origin, estimates standing in for routing", async () => {
    const { owner, pickupLoad } = await seedRoster();

    const ranked = await candidates.rank(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      {
        deliveryId: pickupLoad.id,
      }
    );

    expect(ranked.pickup).toMatchObject({
      latitude: COLUMBUS.latitude,
      longitude: COLUMBUS.longitude,
    });

    expect(
      ranked.data.map((candidate) => [
        candidate.name,
        candidate.origin.kind,
        candidate.origin.city,
        candidate.feasibility,
      ])
    ).toStrictEqual([
      // Of the drivers who make it, the free ones lead, nearest first; one
      // still finishing a load comes after them however close it ends.
      ["Recent drop Dayton", "last_drop", "Dayton", "makes_it"],
      ["History beats home", "last_drop", "Cincinnati", "makes_it"],
      ["Stale drop home Cincinnati", "home_base", "Cincinnati", "makes_it"],
      ["Finishing Springfield", "current_load_end", "Springfield", "makes_it"],
      ["Far Chicago", "last_drop", "Chicago", "late"],
      ["Nowhere", "unknown", null, "unknown"],
      ["On load unplaced end", "unknown", null, "unknown"],
    ]);

    const finishing = ranked.data.find(
      (candidate) => candidate.name === "Finishing Springfield"
    );

    // Free at the end of the final stop's window (no ETA), shown live.
    expect(finishing?.availableAt?.getTime()).toBeCloseTo(
      fromNow(HOUR_MS).getTime(),
      -4
    );

    expect(finishing?.livePosition).toMatchObject({
      latitude: DAYTON.latitude,
      longitude: DAYTON.longitude,
    });

    // About 70 km straight; routing failed, so the estimate stands.
    expect(finishing?.distanceMeters).toBeGreaterThan(65_000);
    expect(finishing?.distanceMeters).toBeLessThan(75_000);
    expect(finishing?.driveSource).toBe("estimated");

    const nowhere = ranked.data.find(
      (candidate) => candidate.name === "Nowhere"
    );

    expect(nowhere).toMatchObject({
      distanceMeters: null,
      driveSeconds: null,
      driveSource: null,
      livePosition: null,
    });

    expect(drivingDurationsTo).toHaveBeenCalledTimes(1);
    expect(drivingDurationsTo.mock.calls[0]?.[0]).toHaveLength(5);
  });

  it("places each current driver where they are now, not where they will be free", async () => {
    const { owner } = await seedRoster();

    const { data } = await candidates.locate(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE
    );

    expect(
      data.map((driver) => [
        driver.name,
        driver.availability.status,
        driver.position?.kind ?? null,
        driver.position?.city ?? null,
        driver.headingTo?.city ?? null,
      ])
    ).toStrictEqual([
      ["Far Chicago", "free", "last_drop", "Chicago", null],
      // On a load: the truck's live position, and the load's end apart.
      ["Finishing Springfield", "on_load", "live", null, "Springfield"],
      ["History beats home", "free", "last_drop", "Cincinnati", null],
      ["Nowhere", "free", null, null, null],
      ["On load unplaced end", "free", null, null, null],
      ["Recent drop Dayton", "free", "last_drop", "Dayton", null],
      ["Stale drop home Cincinnati", "free", "home_base", "Cincinnati", null],
    ]);

    const finishing = data.find(
      (driver) => driver.name === "Finishing Springfield"
    );

    expect(finishing?.position).toMatchObject({
      latitude: DAYTON.latitude,
      longitude: DAYTON.longitude,
    });

    expect(drivingDurationsTo).not.toHaveBeenCalled();
  });

  it("re-ranks with routed drive times for the best few", async () => {
    const { owner, pickupLoad } = await seedRoster();

    // Springfield turns out slower by road than Dayton.
    drivingDurationsTo.mockResolvedValue([3600, 7200, 7300, 19_800, null]);

    const ranked = await candidates.rank(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      {
        deliveryId: pickupLoad.id,
      }
    );

    expect(
      ranked.data.slice(0, 3).map((candidate) => candidate.name)
    ).toStrictEqual([
      "Recent drop Dayton",
      "History beats home",
      "Stale drop home Cincinnati",
    ]);

    expect(ranked.data[0]).toMatchObject({
      driveSeconds: 3600,
      driveSource: "routed",
    });

    // Free in an hour plus 5.5 hours of road misses the window.
    expect(
      ranked.data.find(
        (candidate) => candidate.name === "Finishing Springfield"
      )
    ).toMatchObject({ driveSource: "routed", feasibility: "late" });
  });

  it("frees a driver at the final stop's ETA once it is their next stop", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const driver = await createRosterDriver(owner, "Last leg");

    const load = await createLoad(owner, driver.id, "active", [
      { place: CINCINNATI, city: "Cincinnati", departedAt: fromNow(-HOUR_MS) },
      {
        place: SPRINGFIELD,
        city: "Springfield",
        appointmentEnd: fromNow(5 * HOUR_MS),
      },
    ]);

    await acceptAndTrack(owner, load.id, DAYTON);

    const [finalStop] = await db
      .select({ id: deliveryStops.id })
      .from(deliveryStops)
      .where(
        and(
          eq(deliveryStops.deliveryId, load.id),
          eq(deliveryStops.position, 1)
        )
      );

    // The ETA job routed the truck to the final stop: 30 minutes away.
    await db
      .update(deliveryTrackingSessions)
      .set({
        remainingStopId: finalStop?.id,
        remainingStopLatitude: SPRINGFIELD.latitude,
        remainingStopLongitude: SPRINGFIELD.longitude,
        remainingPointAt: new Date(),
        remainingDistanceMeters: 40_000,
        remainingDurationSeconds: 1800,
      })
      .where(eq(deliveryTrackingSessions.deliveryId, load.id));

    const ranked = await candidates.rank(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      { ...COLUMBUS }
    );

    const availableAt = ranked.data[0]?.availableAt?.getTime();

    expect(availableAt).toBeGreaterThan(fromNow(25 * 60_000).getTime());
    expect(availableAt).toBeLessThan(fromNow(35 * 60_000).getTime());
  });

  it("lists drivers unranked while the pickup is not located", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    await createRosterDriver(owner, "Maya", homeBaseAt(DAYTON, "Dayton"));

    const unlocated = await createLoad(owner, null, "draft", [
      { place: null, city: "Columbus" },
    ]);

    const ranked = await candidates.rank(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      {
        deliveryId: unlocated.id,
      }
    );

    expect(ranked.pickup).toBeNull();

    expect(ranked.data).toMatchObject([
      { name: "Maya", distanceMeters: null, feasibility: "unknown" },
    ]);

    expect(drivingDurationsTo).not.toHaveBeenCalled();
  });

  it("never ranks with another organization's loads or drivers", async () => {
    const { owner, pickupLoad } = await seedRoster();
    const other = await createIntegrationDeliveryOrganization();

    await createRosterDriver(
      other,
      "Other org driver",
      homeBaseAt(COLUMBUS, "Columbus")
    );

    await expect(
      candidates.rank(other.organizationId, ALL_CUSTOMERS_SCOPE, {
        deliveryId: pickupLoad.id,
      })
    ).rejects.toBeInstanceOf(CandidatePickupDeliveryNotFoundException);

    const fromCoordinates = await candidates.rank(
      other.organizationId,
      ALL_CUSTOMERS_SCOPE,
      {
        ...COLUMBUS,
      }
    );

    expect(
      fromCoordinates.data.map((candidate) => candidate.name)
    ).toStrictEqual(["Other org driver"]);

    const own = await candidates.rank(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      { ...COLUMBUS }
    );

    expect(own.data.map((candidate) => candidate.name)).not.toContain(
      "Other org driver"
    );
  });
});
