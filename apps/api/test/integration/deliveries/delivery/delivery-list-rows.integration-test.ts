import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import {
  deliveries,
  deliveryStops,
  deliveryTrackingPoints,
  driverRequests,
  rosterDrivers,
  users,
} from "@/core/database/schemas";
import { DeliveryListRowsRepository } from "@/deliveries/delivery/delivery-list-rows.repository";
import { DeliveryListRepository } from "@/deliveries/delivery/delivery-list.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import {
  createTrackingAssignment,
  insertTrackingSession,
} from "../tracking/tracking.fixtures";

/** A list reader with no chat read markers. */
const LIST_VIEWER_ID = randomUUID();

const listQuery = {
  page: 1,
  pageSize: 25,
  sort: "desc",
  sortBy: "updatedAt",
} as const;

function stop(
  deliveryId: string,
  position: number,
  place: { city: string; region: string },
  progress: { arrivedAt?: Date; departedAt?: Date } = {}
) {
  return {
    ...place,
    ...progress,
    deliveryId,
    position,
    timeZone: "America/Chicago",
    type: position === 0 ? ("pickup" as const) : ("dropoff" as const),
  };
}

describe("delivery list rows (integration)", () => {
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

  it("summarizes lane, progress, next stop, driver and tracking per row", async () => {
    const assignment = await createTrackingAssignment();
    await insertTrackingSession(assignment);

    await db
      .update(users)
      .set({ name: "Daniel Carter" })
      .where(eq(users.id, assignment.driverId));

    await db.insert(deliveryStops).values([
      stop(
        assignment.deliveryId,
        0,
        { city: "Atlanta", region: "GA" },
        {
          arrivedAt: new Date("2026-10-29T08:00:00Z"),
          departedAt: new Date("2026-10-29T09:00:00Z"),
        }
      ),
      stop(
        assignment.deliveryId,
        1,
        { city: "Nashville", region: "TN" },
        {
          arrivedAt: new Date("2026-10-29T13:00:00Z"),
        }
      ),
      stop(assignment.deliveryId, 2, { city: "Joliet", region: "IL" }),
    ]);

    await db.insert(deliveryTrackingPoints).values(
      ["2026-10-29T13:05:00Z", "2026-10-29T13:01:00Z"].map(
        (capturedAt, index) => ({
          accuracy: 5,
          capturedAt: new Date(capturedAt),
          clientCapturedAt: new Date(capturedAt),
          latitude: 36,
          longitude: -86,
          sequence: index + 1,
          sessionId: assignment.id,
        })
      )
    );

    const { data } = await list.list(
      assignment.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      listQuery
    );

    expect(data).toHaveLength(1);

    expect(data[0]).toMatchObject({
      currentRequest: { driverName: "Daniel Carter", state: "accepted" },
      destination: { city: "Joliet", region: "IL" },
      nextStop: {
        arrivedAt: new Date("2026-10-29T13:00:00Z"),
        departedAt: null,
        position: 1,
      },
      origin: { city: "Atlanta", region: "GA" },
      stopProgress: { completed: 1, total: 3 },
      tracking: {
        lastLocationAt: new Date("2026-10-29T13:05:00Z"),
        remainingDistanceMeters: null,
      },
    });
  });

  it("names a waiting request's driver from the organization's own roster", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const other = await createIntegrationDeliveryOrganization();

    const loads = await db
      .insert(deliveries)
      .values(
        ["ROSTER", "OUTSIDE"].map((loadNumber) => ({
          createdBy: owner.userId,
          customerId: owner.customerId,
          loadNumber,
          organizationId: owner.organizationId,
          status: "awaiting_driver" as const,
        }))
      )
      .returning();

    const byNumber = new Map(loads.map((load) => [load.loadNumber, load]));

    await db.insert(rosterDrivers).values([
      {
        createdBy: owner.userId,
        email: "maya@fleet.test",
        name: "Maya Patel",
        organizationId: owner.organizationId,
      },
      // Another organization's roster never names this organization's request.
      {
        createdBy: other.userId,
        email: "outside@fleet.test",
        name: "Someone Else",
        organizationId: other.organizationId,
      },
    ]);

    await db.insert(driverRequests).values([
      {
        deliveryId: byNumber.get("ROSTER")?.id ?? "",
        email: "Maya@Fleet.test",
        senderId: owner.userId,
        state: "pending",
      },
      {
        deliveryId: byNumber.get("OUTSIDE")?.id ?? "",
        email: "outside@fleet.test",
        senderId: owner.userId,
        state: "pending",
      },
    ]);

    const { data } = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      listQuery
    );

    const rows = new Map(data.map((row) => [row.loadNumber, row]));

    expect(rows.get("ROSTER")?.currentRequest).toMatchObject({
      driverName: null,
      rosterDriverName: "Maya Patel",
      state: "pending",
    });

    expect(rows.get("OUTSIDE")?.currentRequest).toMatchObject({
      rosterDriverName: null,
    });
  });

  it("handles deliveries without stops and with every stop departed", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const [draft, completed] = await db
      .insert(deliveries)
      .values(
        ["DRAFT", "DONE"].map((loadNumber) => ({
          createdBy: owner.userId,
          customerId: owner.customerId,
          loadNumber,
          organizationId: owner.organizationId,
          status:
            loadNumber === "DONE" ? ("completed" as const) : ("draft" as const),
        }))
      )
      .returning();

    if (!(draft && completed)) {
      throw new Error("Delivery fixtures were not created");
    }

    const done = {
      arrivedAt: new Date("2026-10-29T08:00:00Z"),
      departedAt: new Date("2026-10-29T09:00:00Z"),
    };

    await db
      .insert(deliveryStops)
      .values([
        stop(completed.id, 0, { city: "Dallas", region: "TX" }, done),
        stop(completed.id, 1, { city: "Tulsa", region: "OK" }, done),
      ]);

    const { data } = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      listQuery
    );

    const byLoad = new Map(data.map((row) => [row.loadNumber, row]));

    expect(byLoad.get("DRAFT")).toMatchObject({
      currentRequest: null,
      destination: null,
      nextStop: null,
      origin: null,
      stopProgress: { completed: 0, total: 0 },
      tracking: null,
    });

    expect(byLoad.get("DONE")).toMatchObject({
      destination: { city: "Tulsa", region: "OK" },
      nextStop: null,
      stopProgress: { completed: 2, total: 2 },
    });

    const other = await createIntegrationDeliveryOrganization();

    await expect(
      list.list(
        other.organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        listQuery
      )
    ).resolves.toMatchObject({
      data: [],
      total: 0,
    });
  });
});
