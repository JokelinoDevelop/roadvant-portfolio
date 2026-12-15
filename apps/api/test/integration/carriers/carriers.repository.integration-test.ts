import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";

import { CarriersRepository } from "@/carriers/carriers.repository";
import type { Delivery } from "@/core/database/schemas";
import {
  carrierDrivers,
  carriers,
  deliveries,
  deliveryStops,
} from "@/core/database/schemas";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

const listQuery = {
  page: 1,
  pageSize: 10,
  sort: "asc" as const,
  sortBy: "name" as const,
  archived: false,
};

type Owner = Awaited<ReturnType<typeof createIntegrationDeliveryOrganization>>;

const MINUTE_MS = 60_000;

async function createLoad(
  owner: Owner,
  carrierId: string,
  status: Delivery["status"]
) {
  const [delivery] = await db
    .insert(deliveries)
    .values({
      organizationId: owner.organizationId,
      customerId: owner.customerId,
      createdBy: owner.userId,
      loadNumber: `LOAD-${randomUUID().slice(0, 8)}`,
      carrierId,
      status,
    })
    .returning();

  if (!delivery) {
    throw new Error("Delivery fixture was not created");
  }

  return delivery;
}

const names = (rows: { name: string }[]) => rows.map((row) => row.name);

/** Stops with an appointment end an hour ago, each reached this many minutes after it. */
async function addStops(deliveryId: string, arrivedAfterMinutes: number[]) {
  const appointmentEnd = new Date(Date.now() - 60 * MINUTE_MS);

  await db.insert(deliveryStops).values(
    arrivedAfterMinutes.map((minutes, position) => ({
      deliveryId,
      position,
      type: position === 0 ? ("pickup" as const) : ("dropoff" as const),
      timeZone: "America/Chicago",
      appointmentEnd,
      arrivedAt: new Date(appointmentEnd.getTime() + minutes * MINUTE_MS),
    }))
  );
}

describe("carriers (integration)", () => {
  let moduleRef: TestingModule;
  let repository: CarriersRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([CarriersRepository]);
    repository = moduleRef.get(CarriersRepository);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("keeps MC and DOT numbers unique per organization only", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const other = await createIntegrationDeliveryOrganization();

    await repository.create(owner.organizationId, owner.userId, {
      name: "Lone Star",
      mcNumber: "804512",
      dotNumber: "2291847",
    });

    await expect(
      repository.create(owner.organizationId, owner.userId, {
        name: "Duplicate MC",
        mcNumber: "804512",
      })
    ).rejects.toMatchObject({
      cause: {
        code: "23505",
        constraint: "carriers_organization_mc_number_uidx",
      },
    });

    await expect(
      repository.create(owner.organizationId, owner.userId, {
        name: "Duplicate DOT",
        dotNumber: "2291847",
      })
    ).rejects.toMatchObject({
      cause: {
        code: "23505",
        constraint: "carriers_organization_dot_number_uidx",
      },
    });

    // Carriers without numbers never collide, and another tenant may reuse them.
    await repository.create(owner.organizationId, owner.userId, {
      name: "No numbers",
    });

    await repository.create(owner.organizationId, owner.userId, {
      name: "No numbers either",
    });

    await repository.create(other.organizationId, other.userId, {
      name: "Lone Star",
      mcNumber: "804512",
      dotNumber: "2291847",
    });

    await expect(
      db.insert(carriers).values({
        name: "Unnormalized",
        mcNumber: "MC-0123",
        organizationId: owner.organizationId,
        createdBy: owner.userId,
      })
    ).rejects.toMatchObject({ cause: { code: "23514" } });
  });

  it("lists by archive state, status and number search with current driver counts", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const other = await createIntegrationDeliveryOrganization();

    const create = (name: string, mcNumber?: string) =>
      repository.create(owner.organizationId, owner.userId, { name, mcNumber });

    const active = await create("Active", "111222");
    const blocked = await create("Blocked");
    const archived = await create("Archived");

    await repository.create(other.organizationId, other.userId, {
      name: "Foreign",
    });

    await repository.update(owner.organizationId, blocked.id, {
      status: "blocked",
    });

    await repository.update(owner.organizationId, archived.id, {
      archivedAt: new Date(),
    });

    await db.insert(carrierDrivers).values([
      {
        organizationId: owner.organizationId,
        carrierId: active.id,
        name: "A",
        email: "a@carrier.test",
      },
      {
        organizationId: owner.organizationId,
        carrierId: active.id,
        name: "B",
        email: "b@carrier.test",
        archivedAt: new Date(),
      },
    ]);

    const current = await repository.list(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      listQuery
    );

    expect(current.data.map((row) => [row.name, row.driverCount])).toEqual([
      ["Active", 1],
      ["Blocked", 0],
    ]);

    expect(current.total).toBe(2);

    const blockedOnly = await repository.list(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      {
        ...listQuery,
        status: "blocked",
      }
    );

    expect(blockedOnly.data.map((row) => row.name)).toEqual(["Blocked"]);

    const archivedOnly = await repository.list(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      {
        ...listQuery,
        archived: true,
      }
    );

    expect(archivedOnly.data.map((row) => row.name)).toEqual(["Archived"]);

    const byNumber = await repository.list(
      owner.organizationId,
      ALL_CUSTOMERS_SCOPE,
      {
        ...listQuery,
        search: "1122",
      }
    );

    expect(byNumber.data.map((row) => row.name)).toEqual(["Active"]);
  });

  it("counts a carrier's completed loads and on-time stops, and orders by them", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const create = (name: string) =>
      repository.create(owner.organizationId, owner.userId, { name });

    const steady = await create("A steady");
    const firstLoad = await createLoad(owner, steady.id, "completed");
    const secondLoad = await createLoad(owner, steady.id, "completed");
    const openLoad = await createLoad(owner, steady.id, "active");
    const cancelledLoad = await createLoad(owner, steady.id, "cancelled");

    await addStops(firstLoad.id, [-10, 25]);
    await addStops(secondLoad.id, [-5]);
    // The stops of a load still under way do not count.
    await addStops(openLoad.id, [45]);

    await create("B new");

    const perfect = await create("C perfect");
    const perfectLoad = await createLoad(owner, perfect.id, "completed");
    await addStops(perfectLoad.id, [0]);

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
        row.loadCount,
      ])
    ).toStrictEqual([
      ["A steady", 2, 2, 1, 3],
      ["B new", 0, 0, 0, 0],
      ["C perfect", 1, 1, 0, 1],
    ]);

    // The newest load that is not cancelled, and none for a carrier without loads.
    expect(byName[0]?.lastLoadAt).toStrictEqual(openLoad.createdAt);
    expect(byName[0]?.lastLoadAt).not.toStrictEqual(cancelledLoad.createdAt);
    expect(byName[1]?.lastLoadAt).toBeNull();

    expect(
      names(await list({ sort: "desc", sortBy: "completedLoads" }))
    ).toStrictEqual(["A steady", "C perfect", "B new"]);

    // A carrier with nothing measured is last whichever way the rest run.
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

    expect(
      hidden.map((row) => [row.completedLoads, row.loadCount, row.lastLoadAt])
    ).toStrictEqual([
      [0, 0, null],
      [0, 0, null],
      [0, 0, null],
    ]);
  });

  it("rejects a delivery referencing another organization's carrier", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const other = await createIntegrationDeliveryOrganization();

    const foreign = await repository.create(
      other.organizationId,
      other.userId,
      { name: "Foreign" }
    );

    await expect(
      db.insert(deliveries).values({
        organizationId: owner.organizationId,
        customerId: owner.customerId,
        carrierId: foreign.id,
        loadNumber: "CROSS-TENANT",
        createdBy: owner.userId,
      })
    ).rejects.toMatchObject({ cause: { code: "23503" } });
  });

  it("stores one lowercase entry per driver email and carrier", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const carrier = await repository.create(
      owner.organizationId,
      owner.userId,
      { name: "Haulers" }
    );

    const driver = {
      organizationId: owner.organizationId,
      carrierId: carrier.id,
      name: "Driver",
    };

    await db
      .insert(carrierDrivers)
      .values({ ...driver, email: "driver@haulers.test" });

    await expect(
      db
        .insert(carrierDrivers)
        .values({ ...driver, email: "driver@haulers.test" })
    ).rejects.toMatchObject({ cause: { code: "23505" } });

    await expect(
      db
        .insert(carrierDrivers)
        .values({ ...driver, email: "Other@Haulers.test" })
    ).rejects.toMatchObject({ cause: { code: "23514" } });
  });
});
