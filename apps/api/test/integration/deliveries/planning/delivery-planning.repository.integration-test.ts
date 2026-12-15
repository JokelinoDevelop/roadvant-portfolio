import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";

import type { Delivery } from "@/core/database/schemas";
import {
  customerLocations,
  deliveries,
  deliveryStops,
  rosterDrivers,
} from "@/core/database/schemas";
import { DeliveryPlanningRepository } from "@/deliveries/planning/delivery-planning.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationCustomer,
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

type Owner = Awaited<ReturnType<typeof createIntegrationDeliveryOrganization>>;

type StopSpec = { city: string; region?: string; locationId?: string };

type LoadSpec = {
  loadNumber?: string;
  customerId?: string;
  status?: Delivery["status"];
  rateCents?: number | null;
  rosterDriverId?: string | null;
  createdAt?: Date;
  stops: StopSpec[];
};

async function createLoad(owner: Owner, spec: LoadSpec) {
  const [delivery] = await db
    .insert(deliveries)
    .values({
      organizationId: owner.organizationId,
      customerId: spec.customerId ?? owner.customerId,
      createdBy: owner.userId,
      loadNumber: spec.loadNumber ?? `LOAD-${randomUUID().slice(0, 8)}`,
      status: spec.status ?? "completed",
      rateCents: spec.rateCents ?? null,
      rosterDriverId: spec.rosterDriverId ?? null,
      createdAt: spec.createdAt ?? new Date(),
    })
    .returning();

  if (!delivery) {
    throw new Error("Delivery fixture was not created");
  }

  if (spec.stops.length === 0) {
    return delivery;
  }

  await db.insert(deliveryStops).values(
    spec.stops.map((stop, position) => ({
      deliveryId: delivery.id,
      position,
      type: position === 0 ? ("pickup" as const) : ("dropoff" as const),
      city: stop.city,
      region: stop.region ?? "GA",
      timeZone: "America/New_York",
      customerLocationId: stop.locationId ?? null,
    }))
  );

  return delivery;
}

async function createLocation(owner: Owner, name: string, city: string) {
  const [location] = await db
    .insert(customerLocations)
    .values({
      organizationId: owner.organizationId,
      customerId: owner.customerId,
      name,
      street: "1 Dock Road",
      city,
      country: "United States",
      timeZone: "America/New_York",
    })
    .returning();

  if (!location) {
    throw new Error("Location fixture was not created");
  }

  return location;
}

describe("delivery planning repository (integration)", () => {
  let moduleRef: TestingModule;
  let repository: DeliveryPlanningRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([DeliveryPlanningRepository]);
    repository = moduleRef.get(DeliveryPlanningRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  describe("lane loads", () => {
    it("finds the customer's booked loads from the pickup to the drop-off, newest first", async () => {
      const owner = await createIntegrationDeliveryOrganization();
      const atlanta = await createLocation(owner, "Peachtree", "Atlanta");
      const day = 86_400_000;

      const older = await createLoad(owner, {
        rateCents: 240_000,
        createdAt: new Date(Date.now() - 3 * day),
        stops: [
          { city: "Atlanta", locationId: atlanta.id },
          { city: "Joliet", region: "IL" },
        ],
      });

      // Typed rather than picked, but in the same city: the same lane.
      const newer = await createLoad(owner, {
        rateCents: 250_000,
        createdAt: new Date(Date.now() - day),
        stops: [
          { city: "atlanta" },
          { city: "Macon" },
          { city: "JOLIET", region: "il" },
        ],
      });

      // Not the lane: reversed, a draft, cancelled, too old, another customer.
      await createLoad(owner, {
        stops: [{ city: "Joliet", region: "IL" }, { city: "Atlanta" }],
      });

      await createLoad(owner, {
        status: "draft",
        stops: [{ city: "Atlanta" }, { city: "Joliet", region: "IL" }],
      });

      await createLoad(owner, {
        status: "cancelled",
        stops: [{ city: "Atlanta" }, { city: "Joliet", region: "IL" }],
      });

      await createLoad(owner, {
        createdAt: new Date(Date.now() - 400 * day),
        stops: [{ city: "Atlanta" }, { city: "Joliet", region: "IL" }],
      });

      const otherCustomer = await createIntegrationCustomer(
        owner.organizationId,
        owner.userId
      );

      await createLoad(owner, {
        customerId: otherCustomer.id,
        stops: [{ city: "Atlanta" }, { city: "Joliet", region: "IL" }],
      });

      const loads = await repository.findLaneLoads(
        owner.organizationId,
        ALL_CUSTOMERS_SCOPE,
        owner.customerId,
        { customerLocationId: atlanta.id, city: "Atlanta", region: "GA" },
        { city: "Joliet", region: "IL" }
      );

      expect(loads.map((load) => load.deliveryId)).toStrictEqual([
        newer.id,
        older.id,
      ]);
    });

    it("never reads another organization's loads", async () => {
      const owner = await createIntegrationDeliveryOrganization();
      const other = await createIntegrationDeliveryOrganization();

      await createLoad(other, {
        stops: [{ city: "Atlanta" }, { city: "Joliet", region: "IL" }],
      });

      await expect(
        repository.findLaneLoads(
          owner.organizationId,
          ALL_CUSTOMERS_SCOPE,
          other.customerId,
          { city: "Atlanta", region: "GA" },
          { city: "Joliet", region: "IL" }
        )
      ).resolves.toStrictEqual([]);
    });

    it("reads nothing for a viewer whose teams do not cover the customer", async () => {
      const owner = await createIntegrationDeliveryOrganization();

      await createLoad(owner, {
        stops: [{ city: "Atlanta" }, { city: "Joliet", region: "IL" }],
      });

      await expect(
        repository.findLaneLoads(
          owner.organizationId,
          {
            kind: "teams",
            organizationId: owner.organizationId,
            userId: owner.userId,
          },
          owner.customerId,
          { city: "Atlanta", region: "GA" },
          { city: "Joliet", region: "IL" }
        )
      ).resolves.toStrictEqual([]);
    });

    it("returns the roster driver of each load for run counts", async () => {
      const owner = await createIntegrationDeliveryOrganization();

      const [driver] = await db
        .insert(rosterDrivers)
        .values({
          organizationId: owner.organizationId,
          createdBy: owner.userId,
          name: "Daniel Carter",
          email: "daniel@fleet.test",
        })
        .returning();

      await createLoad(owner, {
        rosterDriverId: driver?.id ?? null,
        stops: [{ city: "Atlanta" }, { city: "Joliet", region: "IL" }],
      });

      const [load] = await repository.findLaneLoads(
        owner.organizationId,
        ALL_CUSTOMERS_SCOPE,
        owner.customerId,
        { city: "Atlanta", region: "GA" },
        { city: "Joliet", region: "IL" }
      );

      expect(load?.rosterDriverId).toBe(driver?.id);
    });
  });

  describe("load number sequence", () => {
    it("reads the latest load number and the highest number after its prefix", async () => {
      const owner = await createIntegrationDeliveryOrganization();
      const other = await createIntegrationDeliveryOrganization();
      const minute = 60_000;

      await createLoad(owner, {
        loadNumber: "CRF-10600",
        createdAt: new Date(Date.now() - 3 * minute),
        stops: [],
      });

      await createLoad(owner, {
        loadNumber: "CRF-10600-B",
        createdAt: new Date(Date.now() - 2 * minute),
        stops: [],
      });

      await createLoad(owner, {
        loadNumber: "CRF-10533",
        createdAt: new Date(Date.now() - minute),
        stops: [],
      });

      // Another organization's numbers are not this one's sequence.
      await createLoad(other, { loadNumber: "CRF-99999", stops: [] });

      await expect(
        repository.findLatestLoadNumber(owner.organizationId)
      ).resolves.toBe("CRF-10533");

      await expect(
        repository.findHighestInSequence(owner.organizationId, "CRF-")
      ).resolves.toBe("10600");

      await expect(
        repository.findHighestInSequence(owner.organizationId, "XYZ-")
      ).resolves.toBeUndefined();
    });
  });

  it("measures straight-line legs between consecutive points in PostGIS", async () => {
    const legs = await repository.findStraightLineLegs([
      { latitude: 33.749, longitude: -84.388 },
      { latitude: 41.525, longitude: -88.0817 },
      { latitude: 41.525, longitude: -88.0817 },
    ]);

    expect(legs).toHaveLength(2);
    // Atlanta to Joliet is about 920 km as the crow flies.
    expect(legs[0]).toBeGreaterThan(900_000);
    expect(legs[0]).toBeLessThan(940_000);
    expect(legs[1]).toBe(0);
  });
});
