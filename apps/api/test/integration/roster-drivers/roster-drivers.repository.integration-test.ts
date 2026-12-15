import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";

import { geographyPoint } from "@/core/database/geography";
import type { Delivery } from "@/core/database/schemas";
import {
  deliveries,
  deliveryStops,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  driverRequests,
  rosterDrivers,
  users,
} from "@/core/database/schemas";
import { toAvailability } from "@/roster-drivers/roster-driver-availability.sql";
import { RosterDriversRepository } from "@/roster-drivers/roster-drivers.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

type Owner = Awaited<ReturnType<typeof createIntegrationDeliveryOrganization>>;

const MINUTE_MS = 60_000;

const ago = (ms: number) => new Date(Date.now() - ms);

const listQuery = {
  page: 1,
  pageSize: 10,
  sort: "asc" as const,
  sortBy: "name" as const,
  archived: false,
};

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

async function createLoad(
  owner: Owner,
  rosterDriverId: string,
  status: Delivery["status"]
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
    })
    .returning();

  if (!delivery) {
    throw new Error("Delivery fixture was not created");
  }

  return delivery;
}

const names = (rows: { name: string }[]) => rows.map((row) => row.name);

type StopFixture = {
  /** Minutes after the appointment's end the driver arrived; negative is early. */
  arrivedAfterMinutes: number;
  archived?: boolean;
};

/** Stops with an appointment end an hour ago and an arrival around it. */
async function addStops(deliveryId: string, stops: StopFixture[]) {
  const appointmentEnd = ago(60 * MINUTE_MS);

  await db.insert(deliveryStops).values(
    stops.map((stop, position) => ({
      deliveryId,
      position,
      type: position === 0 ? ("pickup" as const) : ("dropoff" as const),
      timeZone: "America/Chicago",
      appointmentEnd,
      arrivedAt: new Date(
        appointmentEnd.getTime() + stop.arrivedAfterMinutes * MINUTE_MS
      ),
      archivedAt: stop.archived ? new Date() : null,
    }))
  );
}

async function offer(
  owner: Owner,
  deliveryId: string,
  expiresAt: Date | null = null
) {
  await db.insert(driverRequests).values({
    deliveryId,
    email: "offer@roster.test",
    senderId: owner.userId,
    sentAt: ago(60 * MINUTE_MS),
    expiresAt,
    state: "pending",
  });
}

/**
 * An accepted assignment with a tracking session whose points are
 * `minutesAgo` old; the newest is stored as the session's last position, as
 * the geofence engine does.
 */
async function acceptWithTracking(
  owner: Owner,
  deliveryId: string,
  minutesAgo: number[],
  { ended = false } = {}
) {
  const id = randomUUID();

  const [driver] = await db
    .insert(users)
    .values({ email: `${id}@roster.test`, name: "Driver account" })
    .returning({ id: users.id });

  if (!driver) {
    throw new Error("Driver fixture was not created");
  }

  const [request] = await db
    .insert(driverRequests)
    .values({
      acceptedAt: new Date(),
      acceptedBy: driver.id,
      deliveryId,
      email: `${id}@roster.test`,
      matchedUserId: driver.id,
      senderId: owner.userId,
      sentAt: ago(120 * MINUTE_MS),
      state: "accepted",
    })
    .returning();

  if (!request) {
    throw new Error("Request fixture was not created");
  }

  const startedAt = ago(90 * MINUTE_MS);
  const lastPositionAt = ago(Math.min(...minutesAgo) * MINUTE_MS);

  await db.insert(deliveryTrackingSessions).values({
    lastPosition: geographyPoint(30, -97),
    lastPositionAt,
    clientStartedAt: startedAt,
    deliveryId,
    driverId: driver.id,
    endReason: ended ? "driver_stop" : null,
    endedAt: ended ? new Date() : null,
    id,
    installationId: randomUUID(),
    organizationId: owner.organizationId,
    requestId: request.id,
    serverStartedAt: startedAt,
  });

  await db.insert(deliveryTrackingPoints).values(
    minutesAgo.map((minutes, index) => ({
      accuracy: 5,
      capturedAt: ago(minutes * MINUTE_MS),
      clientCapturedAt: ago(minutes * MINUTE_MS),
      latitude: 30,
      longitude: -97,
      sequence: index + 1,
      sessionId: id,
    }))
  );
}

describe("roster drivers (integration)", () => {
  let moduleRef: TestingModule;
  let repository: RosterDriversRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([RosterDriversRepository]);
    repository = moduleRef.get(RosterDriversRepository);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("never lists or reads another organization's drivers", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const other = await createIntegrationDeliveryOrganization();

    const own = await createRosterDriver(owner, "Maya Patel", {
      truckNumber: "T-112",
    });

    const foreign = await createRosterDriver(other, "Maya Other", {
      truckNumber: "T-112",
    });

    const { data, total } = await repository.list(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      {
        ...listQuery,
        search: "T-112",
      }
    );

    expect(data.map((driver) => driver.id)).toStrictEqual([own.id]);
    expect(total).toBe(1);

    await expect(
      repository.findById(owner.organizationId, foreign.id, ALL_CUSTOMERS_SCOPE)
    ).resolves.toBeUndefined();

    await expect(
      repository.findByIdForUpdate(owner.organizationId, foreign.id)
    ).resolves.toBeUndefined();
  });

  it("keeps emails unique per organization, archived drivers included", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const other = await createIntegrationDeliveryOrganization();

    await createRosterDriver(owner, "Archived", {
      email: "same@roster.test",
      archivedAt: new Date(),
    });

    await expect(
      createRosterDriver(owner, "Again", { email: "same@roster.test" })
    ).rejects.toMatchObject({
      cause: {
        code: "23505",
        constraint: "roster_drivers_organization_email_uidx",
      },
    });

    await expect(
      createRosterDriver(other, "Elsewhere", { email: "same@roster.test" })
    ).resolves.toMatchObject({ email: "same@roster.test" });
  });

  it("derives availability from the driver's open loads", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const planned = await createRosterDriver(owner, "A planned only");
    await createLoad(owner, planned.id, "draft");

    const offered = await createRosterDriver(owner, "B offered");
    const offeredLoad = await createLoad(owner, offered.id, "awaiting_driver");
    await offer(owner, offeredLoad.id, new Date(Date.now() + 60 * MINUTE_MS));

    const lapsed = await createRosterDriver(owner, "C lapsed offer");
    const lapsedLoad = await createLoad(owner, lapsed.id, "awaiting_driver");
    await offer(owner, lapsedLoad.id, ago(MINUTE_MS));

    const tracking = await createRosterDriver(owner, "D tracking");
    const trackedLoad = await createLoad(owner, tracking.id, "active");
    await acceptWithTracking(owner, trackedLoad.id, [30, 5, 12]);

    const stopped = await createRosterDriver(owner, "E tracking stopped");
    const stoppedLoad = await createLoad(owner, stopped.id, "active");
    await acceptWithTracking(owner, stoppedLoad.id, [3], { ended: true });

    const finished = await createRosterDriver(owner, "F finished");
    await createLoad(owner, finished.id, "completed");

    const { data } = await repository.list(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      listQuery
    );

    const availability = Object.fromEntries(
      data.map((row) => [row.name, toAvailability(row)])
    );

    expect(availability["A planned only"]).toStrictEqual({
      status: "free",
      delivery: null,
      lastLocationAt: null,
    });

    expect(availability["B offered"]).toStrictEqual({
      status: "pending_request",
      delivery: { id: offeredLoad.id, loadNumber: offeredLoad.loadNumber },
      lastLocationAt: null,
    });

    expect(availability["C lapsed offer"]?.status).toBe("free");

    expect(availability["D tracking"]).toMatchObject({
      status: "on_load",
      delivery: { id: trackedLoad.id, loadNumber: trackedLoad.loadNumber },
    });

    // The session's stored last position, while the session is open.
    const lastLocationAt = availability["D tracking"]?.lastLocationAt;

    expect(lastLocationAt?.getTime()).toBeGreaterThan(
      ago(6 * MINUTE_MS).getTime()
    );

    expect(lastLocationAt?.getTime()).toBeLessThan(
      ago(4 * MINUTE_MS).getTime()
    );

    expect(availability["E tracking stopped"]).toMatchObject({
      status: "on_load",
      lastLocationAt: null,
    });

    expect(availability["F finished"]?.status).toBe("free");

    const onLoad = await repository.list(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      {
        ...listQuery,
        availability: "on_load",
      }
    );

    expect(onLoad.data.map((row) => row.name)).toStrictEqual([
      "D tracking",
      "E tracking stopped",
    ]);

    expect(onLoad.total).toBe(2);
  });

  it("lists the archived roster separately", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    await createRosterDriver(owner, "Current");
    await createRosterDriver(owner, "Retired", { archivedAt: new Date() });

    const current = await repository.list(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      listQuery
    );

    const archived = await repository.list(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      {
        ...listQuery,
        archived: true,
      }
    );

    expect(current.data.map((row) => row.name)).toStrictEqual(["Current"]);
    expect(archived.data.map((row) => row.name)).toStrictEqual(["Retired"]);
  });

  it("keeps a driver's status but hides the load when its customer is outside the viewer's scope", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const running = await createRosterDriver(owner, "A running");
    const runningLoad = await createLoad(owner, running.id, "active");
    await acceptWithTracking(owner, runningLoad.id, [5]);

    const offered = await createRosterDriver(owner, "B offered");
    const offeredLoad = await createLoad(owner, offered.id, "awaiting_driver");
    await offer(owner, offeredLoad.id, new Date(Date.now() + 60 * MINUTE_MS));

    // A viewer on no team: every load's customer is outside their scope.
    const outsider = {
      kind: "teams" as const,
      organizationId: owner.organizationId,
      userId: randomUUID(),
    };

    const hidden = await repository.list(
      owner.organizationId,
      outsider,
      listQuery
    );

    expect(
      hidden.data.map((row) => [row.name, toAvailability(row)])
    ).toStrictEqual([
      [
        "A running",
        expect.objectContaining({ status: "on_load", delivery: null }),
      ],
      [
        "B offered",
        { status: "pending_request", delivery: null, lastLocationAt: null },
      ],
    ]);

    const detail = await repository.findById(
      owner.organizationId,
      running.id,
      ALL_CUSTOMERS_SCOPE
    );

    expect(detail && toAvailability(detail).delivery).toStrictEqual({
      id: runningLoad.id,
      loadNumber: runningLoad.loadNumber,
    });
  });

  it("counts a driver's completed loads and on-time stops, and orders by them", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const steady = await createRosterDriver(owner, "A steady");
    const firstLoad = await createLoad(owner, steady.id, "completed");
    const secondLoad = await createLoad(owner, steady.id, "completed");
    const openLoad = await createLoad(owner, steady.id, "active");

    await addStops(firstLoad.id, [
      { arrivedAfterMinutes: -10 },
      { arrivedAfterMinutes: 25 },
      // A stop taken off the load does not count.
      { arrivedAfterMinutes: 90, archived: true },
    ]);

    await addStops(secondLoad.id, [{ arrivedAfterMinutes: -5 }]);
    // Nor do the stops of a load still under way.
    await addStops(openLoad.id, [{ arrivedAfterMinutes: 45 }]);

    await createRosterDriver(owner, "B new");

    const perfect = await createRosterDriver(owner, "C perfect");
    const perfectLoad = await createLoad(owner, perfect.id, "completed");
    await addStops(perfectLoad.id, [{ arrivedAfterMinutes: 0 }]);

    const list = async (
      order: {
        sort: "asc" | "desc";
        sortBy: "completedLoads" | "name" | "onTimePercent";
      },
      scope = ALL_CUSTOMERS_SCOPE
    ) => {
      const { data } = await repository.list(owner.organizationId, scope, {
        ...listQuery,
        ...order,
      });

      return data;
    };

    const byName = await list({ sort: "asc", sortBy: "name" });

    expect(
      byName.map((row) => [
        row.name,
        row.completedLoads,
        row.onTimeStops,
        row.lateStops,
      ])
    ).toStrictEqual([
      ["A steady", 2, 2, 1],
      ["B new", 0, 0, 0],
      ["C perfect", 1, 1, 0],
    ]);

    expect(
      names(await list({ sort: "desc", sortBy: "completedLoads" }))
    ).toStrictEqual(["A steady", "C perfect", "B new"]);

    // A driver with nothing measured is last whichever way the rest run.
    expect(
      names(await list({ sort: "desc", sortBy: "onTimePercent" }))
    ).toStrictEqual(["C perfect", "A steady", "B new"]);

    expect(
      names(await list({ sort: "asc", sortBy: "onTimePercent" }))
    ).toStrictEqual(["A steady", "C perfect", "B new"]);

    // A viewer on no team sees no customer, so no load counts for them.
    const hidden = await list(
      { sort: "asc", sortBy: "name" },
      {
        kind: "teams" as const,
        organizationId: owner.organizationId,
        userId: randomUUID(),
      }
    );

    expect(hidden.map((row) => row.completedLoads)).toStrictEqual([0, 0, 0]);
  });
});
