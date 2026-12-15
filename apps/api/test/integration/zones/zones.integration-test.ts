import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import {
  deliveries,
  deliveryTrackingSessions,
  driverRequests,
  organizationZones,
  rosterDrivers,
  users,
  zoneVisits,
} from "@/core/database/schemas";
import type { Delivery } from "@/core/database/schemas";
import { ZonesRepository } from "@/zones/zones.repository";

import { db } from "../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

type Owner = Awaited<ReturnType<typeof createIntegrationDeliveryOrganization>>;

const HOUR_MS = 3_600_000;

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * HOUR_MS);
}

/** A circular yard of the organization. */
async function zone(organization: Owner) {
  const [created] = await db
    .insert(organizationZones)
    .values({
      organizationId: organization.organizationId,
      createdBy: organization.userId,
      name: `Zone ${randomUUID()}`,
      kind: "yard",
      latitude: 34.06,
      longitude: -117.65,
      arrivalRadiusMeters: 800,
    })
    .returning({ id: organizationZones.id });

  if (!created) {
    throw new Error("Zone fixture was not created");
  }

  return created.id;
}

describe("zones repository (integration)", () => {
  let moduleRef: TestingModule;
  let zones: ZonesRepository;
  let owner: Owner;
  let sequence: number;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([ZonesRepository]);
    zones = moduleRef.get(ZonesRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    owner = await createIntegrationDeliveryOrganization();
    sequence = 0;
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  /** A load with a tracking session run by a new driver, inside `zoneId`. */
  async function truckIn(
    zoneId: string,
    options: {
      status?: Delivery["status"];
      truckNumber?: string;
      driverName?: string;
      enteredHoursAgo?: number;
      confirmed?: boolean;
      exited?: boolean;
      sessionEnded?: boolean;
    } = {}
  ) {
    sequence += 1;

    const [delivery] = await db
      .insert(deliveries)
      .values({
        organizationId: owner.organizationId,
        customerId: owner.customerId,
        createdBy: owner.userId,
        loadNumber: `ZN-${sequence}`,
        status: options.status ?? "active",
        truckNumber: options.truckNumber ?? null,
      })
      .returning({ id: deliveries.id });

    const [driver] = await db
      .insert(users)
      .values({
        email: `driver-${sequence}@zones.test`,
        name: options.driverName ?? `Driver ${sequence}`,
      })
      .returning({ id: users.id });

    if (!(delivery && driver)) {
      throw new Error("Truck fixture was not created");
    }

    const [request] = await db
      .insert(driverRequests)
      .values({
        deliveryId: delivery.id,
        senderId: owner.userId,
        email: `driver-${sequence}@zones.test`,
        state: "accepted",
        matchedUserId: driver.id,
        acceptedBy: driver.id,
        acceptedAt: hoursAgo(4),
      })
      .returning({ id: driverRequests.id });

    if (!request) {
      throw new Error("Request fixture was not created");
    }

    const sessionId = randomUUID();
    const startedAt = hoursAgo(3);
    const enteredAt = hoursAgo(options.enteredHoursAgo ?? 1);

    await db.insert(deliveryTrackingSessions).values({
      id: sessionId,
      deliveryId: delivery.id,
      driverId: driver.id,
      organizationId: owner.organizationId,
      requestId: request.id,
      installationId: randomUUID(),
      clientStartedAt: startedAt,
      serverStartedAt: startedAt,
      endedAt: options.sessionEnded ? new Date() : null,
      endReason: options.sessionEnded ? "completed" : null,
    });

    await db.insert(zoneVisits).values({
      organizationId: owner.organizationId,
      deliveryId: delivery.id,
      sessionId,
      zoneId,
      enteredAt,
      confirmedAt: options.confirmed === false ? null : enteredAt,
      lastInsideAt: options.exited ? hoursAgo(0.5) : new Date(),
      exitedAt: options.exited ? hoursAgo(0.5) : null,
    });

    return { deliveryId: delivery.id, driverId: driver.id };
  }

  it("lists trucks inside now, earliest first, with the roster name when the driver is on the roster", async () => {
    const zoneId = await zone(owner);

    const first = await truckIn(zoneId, {
      truckNumber: "TRK 126",
      enteredHoursAgo: 2,
    });

    await db.insert(rosterDrivers).values({
      organizationId: owner.organizationId,
      name: "K. Lindqvist",
      email: "driver-1@zones.test",
      createdBy: owner.userId,
    });

    await truckIn(zoneId, { driverName: "Daniel Carter", enteredHoursAgo: 1 });

    const rows = await zones.trucksInside(owner.organizationId);

    expect(rows).toEqual([
      {
        zoneId,
        deliveryId: first.deliveryId,
        loadNumber: "ZN-1",
        truckNumber: "TRK 126",
        driverName: "K. Lindqvist",
        enteredAt: expect.any(Date),
      },
      expect.objectContaining({
        zoneId,
        loadNumber: "ZN-2",
        truckNumber: null,
        driverName: "Daniel Carter",
      }),
    ]);
  });

  it("leaves out unconfirmed and exited visits, ended sessions and finished loads", async () => {
    const zoneId = await zone(owner);

    await truckIn(zoneId, { confirmed: false });
    await truckIn(zoneId, { exited: true });
    await truckIn(zoneId, { sessionEnded: true });
    await truckIn(zoneId, { status: "completed" });

    await expect(zones.trucksInside(owner.organizationId)).resolves.toEqual([]);
  });

  it("keeps another organization's trucks out", async () => {
    await truckIn(await zone(owner));

    const other = await createIntegrationDeliveryOrganization();

    await expect(zones.trucksInside(other.organizationId)).resolves.toEqual([]);
  });

  it("deletes a zone with its visits, and only in its own organization", async () => {
    const zoneId = await zone(owner);
    await truckIn(zoneId);

    const other = await createIntegrationDeliveryOrganization();

    await expect(
      zones.delete(other.organizationId, zoneId)
    ).resolves.toBeNull();

    await expect(zones.delete(owner.organizationId, zoneId)).resolves.toBe(
      zoneId
    );

    await expect(
      db.select().from(zoneVisits).where(eq(zoneVisits.zoneId, zoneId))
    ).resolves.toEqual([]);
  });
});
