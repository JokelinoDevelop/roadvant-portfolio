import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import type { Delivery } from "@/core/database/schemas";
import {
  deliveries,
  deliveryStops,
  organizations,
} from "@/core/database/schemas";
import { DeliveryBoardSummaryRepository } from "@/deliveries/delivery/delivery-board-summary.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

const VIEWER_ID = randomUUID();
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

type Owner = Awaited<ReturnType<typeof createIntegrationDeliveryOrganization>>;

type StopInput = {
  type: "pickup" | "dropoff";
  start?: Date;
  end?: Date;
  arrivedAt?: Date;
  departedAt?: Date;
};

async function createDelivery(
  owner: Owner,
  status: Delivery["status"],
  stops: StopInput[],
  completedAt: Date | null = null
) {
  const [delivery] = await db
    .insert(deliveries)
    .values({
      completedAt,
      createdBy: owner.userId,
      customerId: owner.customerId,
      loadNumber: `LOAD-${randomUUID().slice(0, 8)}`,
      organizationId: owner.organizationId,
      status,
    })
    .returning();

  if (!delivery) {
    throw new Error("Delivery fixture was not created");
  }

  if (stops.length > 0) {
    await db.insert(deliveryStops).values(
      stops.map((stop, position) => ({
        appointmentEnd: stop.end ?? null,
        appointmentStart: stop.start ?? null,
        arrivedAt: stop.arrivedAt ?? null,
        deliveryId: delivery.id,
        departedAt: stop.departedAt ?? null,
        position,
        timeZone: "UTC",
        type: stop.type,
      }))
    );
  }

  return delivery;
}

function ago(ms: number) {
  return new Date(Date.now() - ms);
}

function fromNow(ms: number) {
  return new Date(Date.now() + ms);
}

describe("dispatch board summary (integration)", () => {
  let moduleRef: TestingModule;
  let board: DeliveryBoardSummaryRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveryBoardSummaryRepository,
    ]);

    board = moduleRef.get(DeliveryBoardSummaryRepository);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("puts each open load in one stage and leaves cancelled loads and other organizations out", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const other = await createIntegrationDeliveryOrganization();

    await createDelivery(owner, "awaiting_driver", [{ type: "pickup" }]);

    await createDelivery(owner, "active", [
      { type: "pickup" },
      { type: "dropoff" },
    ]);

    await createDelivery(owner, "active", [
      { arrivedAt: ago(30 * MINUTE_MS), type: "pickup" },
      { type: "dropoff" },
    ]);

    await createDelivery(owner, "active", [
      {
        arrivedAt: ago(3 * HOUR_MS),
        departedAt: ago(2 * HOUR_MS),
        type: "pickup",
      },
      { type: "dropoff" },
    ]);

    // On site at the drop-off is still in transit, not at pickup.
    await createDelivery(owner, "active", [
      {
        arrivedAt: ago(3 * HOUR_MS),
        departedAt: ago(2 * HOUR_MS),
        type: "pickup",
      },
      { arrivedAt: ago(10 * MINUTE_MS), type: "dropoff" },
    ]);

    // Nobody asked yet is booked too: the load exists and needs a driver.
    await createDelivery(owner, "draft", [{ type: "pickup" }]);
    await createDelivery(owner, "cancelled", [{ type: "pickup" }]);
    await createDelivery(other, "awaiting_driver", [{ type: "pickup" }]);

    const summary = await board.summary(
      owner.organizationId,
      VIEWER_ID,
      ALL_CUSTOMERS_SCOPE
    );

    expect(summary.stages).toStrictEqual({
      atPickup: 1,
      booked: 2,
      dispatched: 1,
      inTransit: 2,
    });
  });

  it("reports how long the oldest on-site and late loads have waited", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    await createDelivery(owner, "active", [
      { arrivedAt: ago(38 * MINUTE_MS + 20_000), type: "pickup" },
    ]);

    await createDelivery(owner, "active", [
      { arrivedAt: ago(5 * MINUTE_MS), type: "dropoff" },
    ]);

    await createDelivery(owner, "awaiting_driver", [
      {
        end: ago(80 * MINUTE_MS + 20_000),
        start: ago(3 * HOUR_MS),
        type: "pickup",
      },
    ]);

    await createDelivery(owner, "active", [
      { end: ago(15 * MINUTE_MS), start: ago(2 * HOUR_MS), type: "dropoff" },
    ]);

    const summary = await board.summary(
      owner.organizationId,
      VIEWER_ID,
      ALL_CUSTOMERS_SCOPE
    );

    expect(summary.onSite).toStrictEqual({ count: 2, longestMinutes: 38 });
    expect(summary.late).toStrictEqual({ count: 2, longestMinutes: 80 });
  });

  it("has no longest wait when nothing is on site or late", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    await createDelivery(owner, "active", [
      { end: fromNow(3 * HOUR_MS), start: fromNow(HOUR_MS), type: "pickup" },
    ]);

    const summary = await board.summary(
      owner.organizationId,
      VIEWER_ID,
      ALL_CUSTOMERS_SCOPE
    );

    expect(summary.onSite).toStrictEqual({ count: 0, longestMinutes: null });
    expect(summary.late).toStrictEqual({ count: 0, longestMinutes: null });
  });

  it("counts a load without a driver close to pickup as at risk", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    await createDelivery(owner, "awaiting_driver", [
      { end: fromNow(3 * HOUR_MS), start: fromNow(HOUR_MS), type: "pickup" },
    ]);

    // Days away, so no one needs to find a driver yet.
    await createDelivery(owner, "awaiting_driver", [
      {
        end: fromNow(74 * HOUR_MS),
        start: fromNow(72 * HOUR_MS),
        type: "pickup",
      },
    ]);

    const summary = await board.summary(
      owner.organizationId,
      VIEWER_ID,
      ALL_CUSTOMERS_SCOPE
    );

    expect(summary.atRisk).toBe(1);
  });

  it("counts today's stops done and to go, and loads delivered today", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    await db
      .update(organizations)
      .set({ timeZone: "UTC" })
      .where(eq(organizations.id, owner.organizationId));

    // Today in UTC, the organization's zone.
    const now = new Date();

    const midnight = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate()
    );

    const todayAt = (hour: number) => new Date(midnight + hour * HOUR_MS);
    const yesterday = new Date(midnight - 6 * HOUR_MS);

    await createDelivery(
      owner,
      "completed",
      [
        { departedAt: todayAt(0.5), start: todayAt(0.1), type: "pickup" },
        { departedAt: todayAt(0.9), start: todayAt(0.6), type: "dropoff" },
      ],
      todayAt(0.95)
    );

    await createDelivery(owner, "active", [
      { start: todayAt(23), type: "pickup" },
      { start: todayAt(23.5), type: "dropoff" },
    ]);

    // Delivered yesterday: its stops were not today's, and it is not today's delivery.
    await createDelivery(
      owner,
      "completed",
      [{ departedAt: yesterday, start: yesterday, type: "dropoff" }],
      yesterday
    );

    await createDelivery(owner, "cancelled", [
      { start: todayAt(12), type: "pickup" },
    ]);

    const summary = await board.summary(
      owner.organizationId,
      VIEWER_ID,
      ALL_CUSTOMERS_SCOPE
    );

    expect(summary.pickupsToday).toStrictEqual({ done: 1, scheduled: 2 });
    expect(summary.dropsToday).toStrictEqual({ done: 1, scheduled: 2 });
    expect(summary.deliveredToday).toBe(1);
  });
});
