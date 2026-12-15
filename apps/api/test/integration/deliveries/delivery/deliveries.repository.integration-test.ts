import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import type { Delivery } from "@/core/database/schemas";
import {
  deliveryStops,
  deliveries as deliveryRows,
} from "@/core/database/schemas";
import { DeliveriesReadRepository } from "@/deliveries/delivery/deliveries-read.repository";
import { DeliveriesRepository } from "@/deliveries/delivery/deliveries.repository";
import { DeliveryListRowsRepository } from "@/deliveries/delivery/delivery-list-rows.repository";
import { DeliveryListRepository } from "@/deliveries/delivery/delivery-list.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationCustomer,
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

/** A list reader with no chat read markers. */
const LIST_VIEWER_ID = randomUUID();

describe("deliveries repository (integration)", () => {
  let moduleRef: TestingModule;
  let deliveries: DeliveriesRepository;
  let deliveriesRead: DeliveriesReadRepository;
  let deliveryList: DeliveryListRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveriesRepository,
      DeliveriesReadRepository,
      DeliveryListRepository,
      DeliveryListRowsRepository,
    ]);

    deliveries = moduleRef.get(DeliveriesRepository);
    deliveriesRead = moduleRef.get(DeliveriesReadRepository);
    deliveryList = moduleRef.get(DeliveryListRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("stores load details and rejects non-positive measures", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const delivery = await deliveries.create(
      owner.organizationId,
      owner.userId,
      {
        customerId: owner.customerId,
        equipmentType: "reefer",
        loadNumber: "LOAD-DETAILS",
        palletCount: 26,
        trailerLengthFt: 53,
        weightLb: 33_400,
      }
    );

    expect(delivery).toMatchObject({
      equipmentType: "reefer",
      palletCount: 26,
      trailerLengthFt: 53,
      weightLb: 33_400,
    });

    await Promise.all(
      [{ trailerLengthFt: 0 }, { weightLb: -1 }, { palletCount: 0 }].map(
        (measure) =>
          expect(
            db
              .update(deliveryRows)
              .set(measure)
              .where(eq(deliveryRows.id, delivery.id))
          ).rejects.toMatchObject({ cause: { code: "23514" } })
      )
    );
  });

  it("does not return a delivery to another organization", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const other = await createIntegrationDeliveryOrganization();

    const delivery = await deliveries.create(
      owner.organizationId,
      owner.userId,
      {
        customerId: owner.customerId,
        loadNumber: "LOAD-1",
      }
    );

    expect(
      await deliveriesRead.findById(owner.organizationId, delivery.id)
    ).toMatchObject({ id: delivery.id });

    expect(
      await deliveriesRead.findById(other.organizationId, delivery.id)
    ).toBeNull();
  });

  it("includes the next unfinished stop type in list rows", async () => {
    const { organizationId, userId, customerId } =
      await createIntegrationDeliveryOrganization();

    const delivery = await deliveries.create(organizationId, userId, {
      customerId,
      loadNumber: "LOAD-STOP-TYPE",
    });

    await db.insert(deliveryStops).values([
      {
        deliveryId: delivery.id,
        type: "pickup",
        position: 0,
        timeZone: "UTC",
        departedAt: new Date(),
      },
      {
        deliveryId: delivery.id,
        type: "dropoff",
        position: 1,
        timeZone: "UTC",
      },
    ]);

    const result = await deliveryList.list(
      organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {
        page: 1,
        pageSize: 10,
        sort: "asc",
        sortBy: "updatedAt",
      }
    );

    expect(result.data[0]?.nextStop).toMatchObject({
      type: "dropoff",
      position: 1,
    });
  });

  it("scopes unique load numbers to their organization", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const other = await createIntegrationDeliveryOrganization();

    await deliveries.create(owner.organizationId, owner.userId, {
      customerId: owner.customerId,
      loadNumber: "LOAD-1",
    });

    await expect(
      deliveries.create(other.organizationId, other.userId, {
        customerId: other.customerId,
        loadNumber: "LOAD-1",
      })
    ).resolves.toMatchObject({ loadNumber: "LOAD-1" });

    await expect(
      deliveries.create(owner.organizationId, owner.userId, {
        customerId: owner.customerId,
        loadNumber: "LOAD-1",
      })
    ).rejects.toMatchObject({ cause: { code: "23505" } });
  });

  it("does not return a delivery revision counter", async () => {
    const { organizationId, userId, customerId } =
      await createIntegrationDeliveryOrganization();

    const delivery = await deliveries.create(organizationId, userId, {
      customerId,
      loadNumber: "LOAD-NO-REVISION",
    });

    expect(delivery).not.toHaveProperty("version");
  });

  it("refreshes updatedAt for a delivery update", async () => {
    const { organizationId, userId, customerId } =
      await createIntegrationDeliveryOrganization();

    const delivery = await deliveries.create(organizationId, userId, {
      customerId,
      loadNumber: "LOAD-TIMESTAMP",
    });

    const earlier = new Date("2000-01-01T00:00:00.000Z");

    await db
      .update(deliveryRows)
      .set({ updatedAt: earlier })
      .where(eq(deliveryRows.id, delivery.id));

    await deliveries.update(organizationId, delivery.id, {
      loadNumber: "LOAD-TIMESTAMP-UPDATED",
    });

    const [updated] = await db
      .select({ updatedAt: deliveryRows.updatedAt })
      .from(deliveryRows)
      .where(eq(deliveryRows.id, delivery.id));

    expect(updated?.updatedAt.getTime()).toBeGreaterThan(earlier.getTime());
  });

  it("counts every reachable status while one status filter is active", async () => {
    const { organizationId, userId } =
      await createIntegrationDeliveryOrganization();

    await createDeliveries(organizationId, userId, [
      "active",
      "draft",
      "draft",
    ]);

    // A view switcher reads the sibling tabs off these counts. Deriving them
    // from the filtered scope instead would report every other status as empty
    // while a filter is active, telling the user those views are empty.
    const result = await deliveryList.list(
      organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {
        page: 1,
        pageSize: 10,
        sort: "asc",
        sortBy: "updatedAt",
        status: "draft",
      }
    );

    expect(result.total).toBe(2);
    expect(result.data).toHaveLength(2);

    expect(result.statusCounts).toStrictEqual({
      active: 1,
      awaiting_driver: 0,
      cancelled: 0,
      completed: 0,
      draft: 2,
    });
  });

  it("scopes status counts to the organization and the search term", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const other = await createIntegrationDeliveryOrganization();

    await createDeliveries(owner.organizationId, owner.userId, [
      "active",
      "draft",
    ]);

    await createDeliveries(other.organizationId, other.userId, [
      "cancelled",
      "cancelled",
      "cancelled",
    ]);

    const result = await deliveryList.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {
        page: 1,
        pageSize: 10,
        search: "LOAD-DRAFT",
        sort: "asc",
        sortBy: "updatedAt",
      }
    );

    expect(result.statusCounts).toStrictEqual({
      active: 0,
      awaiting_driver: 0,
      cancelled: 0,
      completed: 0,
      draft: 1,
    });
  });

  it.each([
    // A load still being planned is an open load without a driver.
    {
      view: "ongoing" as const,
      statuses: ["active", "awaiting_driver", "draft"],
      outside: "completed" as const,
    },
    {
      view: "history" as const,
      statuses: ["completed", "cancelled"],
      outside: "draft" as const,
    },
  ])(
    "filters $view before pagination while retaining sibling counts",
    async ({ view, statuses, outside }) => {
      const owner = await createIntegrationDeliveryOrganization();
      const other = await createIntegrationDeliveryOrganization();

      await createDeliveries(owner.organizationId, owner.userId, [
        "draft",
        "active",
        "awaiting_driver",
        "completed",
        "cancelled",
      ]);

      await createDeliveries(other.organizationId, other.userId, [
        "active",
        "completed",
      ]);

      // One load a page, so every page is the view's own.
      const pages = await Promise.all(
        statuses.map((_, index) =>
          deliveryList.list(
            owner.organizationId,
            LIST_VIEWER_ID,
            ALL_CUSTOMERS_SCOPE,
            {
              page: index + 1,
              pageSize: 1,
              sort: "asc",
              sortBy: "updatedAt",
              view,
            }
          )
        )
      );

      const [first] = pages;

      if (!first) {
        throw new Error("The view listed no page");
      }

      expect(pages.map((page) => page.total)).toEqual(
        statuses.map(() => statuses.length)
      );

      expect(
        new Set(pages.flatMap((page) => page.data.map((row) => row.id))).size
      ).toBe(statuses.length);

      expect(
        pages.flatMap((page) => page.data.map((row) => row.status)).toSorted()
      ).toEqual(statuses.toSorted());

      expect(first.statusCounts).toEqual({
        active: 1,
        awaiting_driver: 1,
        completed: 1,
        cancelled: 1,
        draft: 1,
      });

      const empty = await deliveryList.list(
        owner.organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        {
          page: 1,
          pageSize: 10,
          sort: "asc",
          sortBy: "updatedAt",
          view,
          // A load of another view: counted beside this one, never listed.
          search: `LOAD-${outside.toUpperCase()}`,
        }
      );

      expect(empty.total).toBe(0);
      expect(empty.data).toEqual([]);
      expect(empty.statusCounts[outside]).toBe(1);
    }
  );

  /** Seeds one `LOAD-<STATUS>-<n>` delivery per entry, in the given status. */
  async function createDeliveries(
    organizationId: string,
    userId: string,
    statuses: Delivery["status"][]
  ): Promise<void> {
    const customer = await createIntegrationCustomer(organizationId, userId);
    const customerId = customer.id;
    const occurrences = new Map<Delivery["status"], number>();

    for (const status of statuses) {
      const index = occurrences.get(status) ?? 0;
      occurrences.set(status, index + 1);

      // oxlint-disable-next-line eslint/no-await-in-loop
      const delivery = await deliveries.create(organizationId, userId, {
        customerId,
        loadNumber: `LOAD-${status.toUpperCase()}-${index}`,
      });

      // oxlint-disable-next-line eslint/no-await-in-loop
      await db
        .update(deliveryRows)
        .set({ status })
        .where(eq(deliveryRows.id, delivery.id));
    }
  }
});
