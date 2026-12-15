import { randomUUID } from "node:crypto";

import type { Delivery } from "@/core/database/schemas";
import { customers, deliveries, deliveryStops } from "@/core/database/schemas";
import { CustomersRepository } from "@/customers/customers.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

// oxlint-disable eslint/no-await-in-loop -- Sequential pages are intentional.
import { db } from "../../helpers/test-database";
import {
  createRepositoryTestModule,
  createIntegrationOrganization,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

const namesOf = (rows: { name: string }[]) => rows.map((row) => row.name);

describe("customers (integration)", () => {
  beforeEach(resetIntegrationDatabase);

  it("rejects blank names and allows duplicate customer names", async () => {
    const owner = await createIntegrationOrganization();

    await expect(
      db.insert(customers).values({
        name: "   ",
        organizationId: owner.organizationId,
        createdBy: owner.userId,
      })
    ).rejects.toMatchObject({ cause: { code: "23514" } });

    expect(await db.select().from(customers)).toEqual([]);

    const [first] = await db
      .insert(customers)
      .values({
        name: "Customer",
        organizationId: owner.organizationId,
        createdBy: owner.userId,
      })
      .returning();

    const [second] = await db
      .insert(customers)
      .values({
        name: "Customer",
        organizationId: owner.organizationId,
        createdBy: owner.userId,
      })
      .returning();

    if (!first || !second) {
      throw new Error("Customer fixtures were not created");
    }

    expect(first.id).not.toBe(second.id);
    expect(await db.select().from(customers)).toHaveLength(2);
  });

  it("filters active/archive, escapes literal search and paginates duplicate names deterministically", async () => {
    const owner = await createIntegrationOrganization();
    const moduleRef = await createRepositoryTestModule([CustomersRepository]);
    const repository = moduleRef.get(CustomersRepository);

    try {
      const names = ["50%_\\ Logistics", "50xx Logistics", "Same", "Same"];
      const rows: (typeof customers.$inferSelect)[] = [];

      for (const name of names) {
        rows.push(
          ...(await db
            .insert(customers)
            .values({
              name,
              organizationId: owner.organizationId,
              createdBy: owner.userId,
            })
            .returning())
        );
      }

      const params = {
        page: 1,
        pageSize: 1,
        sort: "asc" as const,
        sortBy: "name" as const,
        status: "active" as const,
        withoutTeam: false,
      };

      for (const search of ["%", "_", "\\", "logistics"]) {
        const result = await repository.list(
          owner.organizationId,
          ALL_CUSTOMERS_SCOPE,
          {
            ...params,
            search,
          }
        );

        expect(result.data[0]?.id).toBe(rows[0]?.id);
        expect(result.total).toBe(search === "logistics" ? 2 : 1);
      }

      const expected = rows
        .slice(2)
        .map((row) => row.id)
        .toSorted();

      for (const sort of ["asc", "desc"] as const) {
        const first = await repository.list(
          owner.organizationId,
          ALL_CUSTOMERS_SCOPE,
          {
            ...params,
            sort,
            search: "Same",
          }
        );

        const second = await repository.list(
          owner.organizationId,
          ALL_CUSTOMERS_SCOPE,
          {
            ...params,
            sort,
            search: "Same",
            page: 2,
          }
        );

        expect([first.data[0]?.id, second.data[0]?.id]).toEqual(expected);
      }

      const [firstRow] = rows;

      if (!firstRow) {
        throw new Error("Missing fixture");
      }

      await repository.update(owner.organizationId, firstRow.id, {
        archivedAt: new Date(),
      });

      const active = await repository.list(
        owner.organizationId,
        ALL_CUSTOMERS_SCOPE,
        {
          ...params,
          search: "%",
        }
      );

      const archived = await repository.list(
        owner.organizationId,
        ALL_CUSTOMERS_SCOPE,
        {
          ...params,
          search: "%",
          status: "archived",
        }
      );

      expect(active.total).toBe(0);
      expect(archived.data[0]?.id).toBe(firstRow.id);
    } finally {
      await moduleRef.close();
    }
  });

  it("gives each customer its loads, open loads and on-time stops, and orders by them", async () => {
    const owner = await createIntegrationOrganization();
    const moduleRef = await createRepositoryTestModule([CustomersRepository]);
    const repository = moduleRef.get(CustomersRepository);

    const createCustomer = async (name: string) => {
      const [customer] = await db
        .insert(customers)
        .values({
          name,
          organizationId: owner.organizationId,
          createdBy: owner.userId,
        })
        .returning();

      if (!customer) {
        throw new Error("Customer fixture was not created");
      }

      return customer;
    };

    const createLoad = async (
      customerId: string,
      status: Delivery["status"],
      createdAt: Date
    ) => {
      const [delivery] = await db
        .insert(deliveries)
        .values({
          organizationId: owner.organizationId,
          customerId,
          createdBy: owner.userId,
          loadNumber: `LOAD-${randomUUID().slice(0, 8)}`,
          status,
          createdAt,
        })
        .returning();

      if (!delivery) {
        throw new Error("Delivery fixture was not created");
      }

      return delivery;
    };

    const MINUTE_MS = 60_000;
    const appointmentEnd = new Date(Date.now() - 60 * MINUTE_MS);

    /** Stops each reached this many minutes after their appointment's end. */
    const addStops = async (deliveryId: string, arrivedAfter: number[]) => {
      await db.insert(deliveryStops).values(
        arrivedAfter.map((minutes, position) => ({
          deliveryId,
          position,
          type: position === 0 ? ("pickup" as const) : ("dropoff" as const),
          timeZone: "America/Chicago",
          appointmentEnd,
          arrivedAt: new Date(appointmentEnd.getTime() + minutes * MINUTE_MS),
        }))
      );
    };

    const day = (daysAgo: number) =>
      new Date(Date.now() - daysAgo * 24 * 60 * MINUTE_MS);

    try {
      const steady = await createCustomer("A steady");
      const firstLoad = await createLoad(steady.id, "completed", day(9));
      const secondLoad = await createLoad(steady.id, "completed", day(8));
      const openLoad = await createLoad(steady.id, "active", day(7));
      await createLoad(steady.id, "cancelled", day(1));

      await addStops(firstLoad.id, [-10, 25]);
      await addStops(secondLoad.id, [-5]);
      // The stops of a load still under way do not count.
      await addStops(openLoad.id, [45]);

      await createCustomer("B new");

      const perfect = await createCustomer("C perfect");
      const perfectLoad = await createLoad(perfect.id, "completed", day(3));
      await addStops(perfectLoad.id, [0]);

      const list = async (
        sortBy: "lastLoadAt" | "loadCount" | "name" | "onTimePercent",
        sort: "asc" | "desc"
      ) => {
        const { data } = await repository.list(
          owner.organizationId,
          ALL_CUSTOMERS_SCOPE,
          {
            page: 1,
            pageSize: 10,
            sort,
            sortBy,
            status: "active",
            withoutTeam: false,
          }
        );

        return data;
      };

      const byName = await list("name", "asc");

      expect(
        byName.map((row) => [
          row.name,
          row.loadCount,
          row.openLoads,
          row.onTimeStops,
          row.lateStops,
        ])
      ).toStrictEqual([
        ["A steady", 3, 1, 2, 1],
        ["B new", 0, 0, 0, 0],
        ["C perfect", 1, 0, 1, 0],
      ]);

      // The newest load that is not cancelled, and none without loads.
      expect(byName[0]?.lastLoadAt).toStrictEqual(openLoad.createdAt);
      expect(byName[1]?.lastLoadAt).toBeNull();

      expect(namesOf(await list("loadCount", "desc"))).toStrictEqual([
        "A steady",
        "C perfect",
        "B new",
      ]);

      // A customer with nothing to rank is last whichever way the rest run.
      expect(namesOf(await list("onTimePercent", "desc"))).toStrictEqual([
        "C perfect",
        "A steady",
        "B new",
      ]);

      expect(namesOf(await list("onTimePercent", "asc"))).toStrictEqual([
        "A steady",
        "C perfect",
        "B new",
      ]);

      expect(namesOf(await list("lastLoadAt", "desc"))).toStrictEqual([
        "C perfect",
        "A steady",
        "B new",
      ]);

      expect(namesOf(await list("lastLoadAt", "asc"))).toStrictEqual([
        "A steady",
        "C perfect",
        "B new",
      ]);
    } finally {
      await moduleRef.close();
    }
  });
});
