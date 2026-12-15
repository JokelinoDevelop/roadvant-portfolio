import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { and, eq, sql } from "drizzle-orm";

import type { Delivery } from "@/core/database/schemas";
import {
  customers,
  deliveries,
  deliveryStops,
  organizations,
} from "@/core/database/schemas";
import { DeliveryListRowsRepository } from "@/deliveries/delivery/delivery-list-rows.repository";
import { todayRange } from "@/deliveries/delivery/delivery-list.joins";
import { DeliveryListRepository } from "@/deliveries/delivery/delivery-list.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

/** A list reader with no chat read markers. */
const LIST_VIEWER_ID = randomUUID();

const HOUR_MS = 60 * 60_000;

const baseQuery = {
  page: 1,
  pageSize: 25,
  sort: "desc",
  sortBy: "updatedAt",
} as const;

type Owner = Awaited<ReturnType<typeof createIntegrationDeliveryOrganization>>;

type NextStopInput = {
  type?: "pickup" | "dropoff";
  start?: Date | null;
  end?: Date | null;
  arrivedAt?: Date | null;
};

async function createDelivery(
  owner: Owner,
  loadNumber: string,
  status: Delivery["status"],
  nextStop: NextStopInput | null
) {
  const [delivery] = await db
    .insert(deliveries)
    .values({
      createdBy: owner.userId,
      customerId: owner.customerId,
      loadNumber,
      organizationId: owner.organizationId,
      status,
    })
    .returning();

  if (!delivery) {
    throw new Error("Delivery fixture was not created");
  }

  if (nextStop) {
    await db.insert(deliveryStops).values({
      appointmentEnd: nextStop.end ?? null,
      appointmentStart: nextStop.start ?? null,
      arrivedAt: nextStop.arrivedAt ?? null,
      deliveryId: delivery.id,
      position: 0,
      timeZone: "UTC",
      type: nextStop.type ?? "pickup",
    });
  }

  return delivery;
}

/**
 * The load a caller describes without its load number: Blue Ridge Produce's
 * PO-480198, Harbor Cold Storage in Savannah to Northside Distribution in
 * Knoxville.
 */
async function createBlueRidgeLoad(owner: Owner, loadNumber: string) {
  const [customer] = await db
    .insert(customers)
    .values({
      createdBy: owner.userId,
      name: "Blue Ridge Produce",
      organizationId: owner.organizationId,
    })
    .returning({ id: customers.id });

  if (!customer) {
    throw new Error("Customer fixture was not created");
  }

  const [delivery] = await db
    .insert(deliveries)
    .values({
      createdBy: owner.userId,
      customerId: customer.id,
      customerReference: "PO-480198",
      loadNumber,
      organizationId: owner.organizationId,
      status: "active",
    })
    .returning({ id: deliveries.id });

  if (!delivery) {
    throw new Error("Delivery fixture was not created");
  }

  await db.insert(deliveryStops).values([
    {
      city: "Savannah",
      deliveryId: delivery.id,
      locationName: "Harbor Cold Storage",
      position: 0,
      timeZone: "UTC",
      type: "pickup",
    },
    {
      city: "Knoxville",
      deliveryId: delivery.id,
      locationName: "Northside Distribution",
      position: 1,
      timeZone: "UTC",
      type: "dropoff",
    },
  ]);

  return delivery.id;
}

async function setTimeZone(organizationId: string, timeZone: string) {
  await db
    .update(organizations)
    .set({ timeZone })
    .where(eq(organizations.id, organizationId));
}

/** The database's own idea of today's start in `timeZone`. */
async function todayStart(timeZone: string) {
  const { start } = todayRange(timeZone);

  const result = await db.execute<{ start: Date | string }>(
    sql`SELECT ${start} AS start`
  );

  const value = result.rows[0]?.start;

  if (value === undefined) {
    throw new Error("Today's start was not computed");
  }

  return new Date(value);
}

describe("delivery list filters and today counts (integration)", () => {
  let moduleRef: TestingModule;
  let list: DeliveryListRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveryListRepository,
      DeliveryListRowsRepository,
    ]);

    list = moduleRef.get(DeliveryListRepository);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("computes today's range from local midnight in the zone", async () => {
    const start = await todayStart("Asia/Tokyo");

    const localClock = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      minute: "2-digit",
      timeZone: "Asia/Tokyo",
    }).format(start);

    expect(localClock).toBe("00:00");
  });

  it("counts today's work in each organization's own time zone", async () => {
    const tokyo = await createIntegrationDeliveryOrganization();
    const chicago = await createIntegrationDeliveryOrganization();
    await setTimeZone(tokyo.organizationId, "Asia/Tokyo");
    await setTimeZone(chicago.organizationId, "America/Chicago");

    const tokyoStart = await todayStart("Asia/Tokyo");
    const chicagoStart = await todayStart("America/Chicago");
    const tokyoMorning = new Date(tokyoStart.getTime() + 9 * HOUR_MS);
    const chicagoMorning = new Date(chicagoStart.getTime() + 9 * HOUR_MS);

    await createDelivery(tokyo, "TOKYO-PICKUP", "awaiting_driver", {
      start: tokyoMorning,
      type: "pickup",
    });

    // A load nobody was asked to drive yet is still today's work.
    await createDelivery(tokyo, "TOKYO-UNASSIGNED", "draft", {
      start: new Date(tokyoMorning.getTime() + HOUR_MS),
      type: "pickup",
    });

    await createDelivery(tokyo, "TOKYO-CANCELLED", "cancelled", {
      start: tokyoMorning,
      type: "pickup",
    });

    await createDelivery(chicago, "CHICAGO-DROP", "active", {
      start: chicagoMorning,
      type: "dropoff",
    });

    await createDelivery(chicago, "CHICAGO-ON-SITE", "active", {
      arrivedAt: new Date(Date.now() - HOUR_MS),
      start: new Date(Date.now() - 2 * HOUR_MS),
    });

    await createDelivery(chicago, "CHICAGO-LATE", "awaiting_driver", {
      end: new Date(Date.now() - 60_000),
      start: new Date(Date.now() - 3 * HOUR_MS),
    });

    const tokyoPage = await list.list(
      tokyo.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      baseQuery
    );

    const chicagoPage = await list.list(
      chicago.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      baseQuery
    );

    expect(tokyoPage.today).toStrictEqual({
      drops: 0,
      late: 0,
      onSite: 0,
      pickups: 2,
    });

    expect(chicagoPage.today).toMatchObject({ drops: 1, late: 1, onSite: 1 });

    const todayView = await list.list(
      tokyo.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {
        ...baseQuery,
        sort: "asc",
        sortBy: "nextAppointment",
        view: "today",
      }
    );

    expect(todayView.data.map((row) => row.loadNumber)).toStrictEqual([
      "TOKYO-PICKUP",
      "TOKYO-UNASSIGNED",
    ]);
  });

  it("lists the loads whose next stop is on a chosen day of the organization's calendar", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    // Tokyo is nine hours ahead of UTC: its 4 December runs from 15:00 UTC
    // on the 3rd to 15:00 UTC on the 4th.
    await setTimeZone(owner.organizationId, "Asia/Tokyo");

    await createDelivery(owner, "DAY-BEFORE", "active", {
      start: new Date("2026-12-03T14:59:00.000Z"),
    });

    await createDelivery(owner, "DAY-FIRST-MINUTE", "active", {
      start: new Date("2026-12-03T15:00:00.000Z"),
    });

    await createDelivery(owner, "DAY-LAST-MINUTE", "awaiting_driver", {
      start: new Date("2026-12-04T14:59:00.000Z"),
    });

    await createDelivery(owner, "DAY-AFTER", "active", {
      start: new Date("2026-12-04T15:00:00.000Z"),
    });

    await createDelivery(owner, "DAY-UNSCHEDULED", "active", {});

    const page = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {
        ...baseQuery,
        nextStopDay: "2026-12-04",
        sort: "asc",
        sortBy: "nextAppointment",
        view: "ongoing",
      }
    );

    expect(page.data.map((row) => row.loadNumber)).toStrictEqual([
      "DAY-FIRST-MINUTE",
      "DAY-LAST-MINUTE",
    ]);

    expect(page.total).toBe(2);
  });

  it("filters by next stop and sorts by next appointment either way, unscheduled last, across pages", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const now = Date.now();

    await createDelivery(owner, "LATER", "active", {
      start: new Date(now + 3 * HOUR_MS),
      type: "dropoff",
    });

    await createDelivery(owner, "SOON", "active", {
      start: new Date(now + HOUR_MS),
      type: "pickup",
    });

    await createDelivery(owner, "UNSCHEDULED", "active", {});

    const sorted = {
      ...baseQuery,
      pageSize: 2,
      sort: "asc",
      sortBy: "nextAppointment",
    } as const;

    const first = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      sorted
    );

    const second = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {
        ...sorted,
        page: 2,
      }
    );

    expect(first.data.map((row) => row.loadNumber)).toStrictEqual([
      "SOON",
      "LATER",
    ]);

    expect(second.data.map((row) => row.loadNumber)).toStrictEqual([
      "UNSCHEDULED",
    ]);

    const latestFirst = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {
        ...sorted,
        pageSize: 25,
        sort: "desc",
      }
    );

    expect(latestFirst.data.map((row) => row.loadNumber)).toStrictEqual([
      "LATER",
      "SOON",
      "UNSCHEDULED",
    ]);

    const window = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {
        ...baseQuery,
        nextStopFrom: new Date(now).toISOString(),
        nextStopTo: new Date(now + 2 * HOUR_MS).toISOString(),
      }
    );

    expect(window.data.map((row) => row.loadNumber)).toStrictEqual(["SOON"]);
    expect(window.total).toBe(1);

    const dropoffs = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {
        ...baseQuery,
        nextStopType: "dropoff",
      }
    );

    expect(dropoffs.data.map((row) => row.loadNumber)).toStrictEqual(["LATER"]);
  });

  it("leads the urgency order with loads needing attention, on every page", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const now = Date.now();

    // Created first, so by the latest update it would fall to the second page.
    await createDelivery(owner, "LATE", "active", {
      end: new Date(now - HOUR_MS),
      start: new Date(now - 2 * HOUR_MS),
    });

    await createDelivery(owner, "LATER-TODAY", "active", {
      end: new Date(now + 6 * HOUR_MS),
      start: new Date(now + 5 * HOUR_MS),
    });

    await createDelivery(owner, "SOON", "active", {
      end: new Date(now + 4 * HOUR_MS),
      start: new Date(now + 3 * HOUR_MS),
    });

    const byUrgency = {
      ...baseQuery,
      pageSize: 2,
      sortBy: "urgency",
      view: "ongoing",
    } as const;

    const pages = await Promise.all(
      [1, 2].map((page) =>
        list.list(owner.organizationId, LIST_VIEWER_ID, ALL_CUSTOMERS_SCOPE, {
          ...byUrgency,
          page,
        })
      )
    );

    const rows = pages.flatMap((page) => page.data);

    // The late load first, then the rest by their next stop, soonest first.
    expect(rows.map((row) => row.loadNumber)).toStrictEqual([
      "LATE",
      "SOON",
      "LATER-TODAY",
    ]);

    // Another order stands alone: nothing is pulled to the front.
    const byUpdate = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      { ...baseQuery, view: "ongoing" }
    );

    expect(byUpdate.data.map((row) => row.loadNumber)).toStrictEqual([
      "SOON",
      "LATER-TODAY",
      "LATE",
    ]);
  });

  it("keeps filters inside the tenant", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const other = await createIntegrationDeliveryOrganization();

    await createDelivery(other, "OTHER-SOON", "active", {
      start: new Date(Date.now() + HOUR_MS),
    });

    const page = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {
        ...baseQuery,
        customerId: other.customerId,
        sortBy: "nextAppointment",
      }
    );

    expect(page.total).toBe(0);

    expect(page.today).toStrictEqual({
      drops: 0,
      late: 0,
      onSite: 0,
      pickups: 0,
    });
  });

  it.each([
    { field: "its customer's name", search: "blue ridge" },
    { field: "its customer reference", search: "480198" },
    { field: "a stop's location name", search: "harbor cold" },
    { field: "a later stop's city", search: "knoxville" },
  ])("finds a load by $field", async ({ search }) => {
    const owner = await createIntegrationDeliveryOrganization();
    await createBlueRidgeLoad(owner, "CALLED-IN");
    await createDelivery(owner, "UNRELATED", "active", {});

    const page = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      { ...baseQuery, search }
    );

    expect(page.data.map((row) => row.loadNumber)).toStrictEqual(["CALLED-IN"]);

    expect(page.total).toBe(1);
  });

  it("does not find a load by a stop removed from it", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const deliveryId = await createBlueRidgeLoad(owner, "REROUTED");

    await db
      .update(deliveryStops)
      .set({ archivedAt: new Date() })
      .where(
        and(
          eq(deliveryStops.deliveryId, deliveryId),
          eq(deliveryStops.city, "Knoxville")
        )
      );

    const [removedStop, keptStop] = await Promise.all(
      ["knoxville", "savannah"].map((search) =>
        list.list(owner.organizationId, LIST_VIEWER_ID, ALL_CUSTOMERS_SCOPE, {
          ...baseQuery,
          search,
        })
      )
    );

    expect(removedStop?.total).toBe(0);

    expect(keptStop?.data.map((row) => row.loadNumber)).toStrictEqual([
      "REROUTED",
    ]);
  });

  it("keeps search inside the tenant", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const other = await createIntegrationDeliveryOrganization();
    await createDelivery(owner, "OWN-LOAD", "active", {});
    await createBlueRidgeLoad(other, "OTHER-LOAD");

    const searches = ["blue ridge", "480198", "harbor cold", "knoxville"];

    const ownerPages = await Promise.all(
      searches.map((search) =>
        list.list(owner.organizationId, LIST_VIEWER_ID, ALL_CUSTOMERS_SCOPE, {
          ...baseQuery,
          search,
        })
      )
    );

    expect(
      ownerPages.map((page) => ({
        active: page.statusCounts.active,
        loadNumbers: page.data.map((row) => row.loadNumber),
        total: page.total,
      }))
    ).toStrictEqual(
      searches.map(() => ({ active: 0, loadNumbers: [], total: 0 }))
    );

    // The same terms do find the load for the organization that owns it.
    const otherPage = await list.list(
      other.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      { ...baseQuery, search: "blue ridge" }
    );

    expect(otherPage.data.map((row) => row.loadNumber)).toStrictEqual([
      "OTHER-LOAD",
    ]);
  });
});
