import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";

import { deliveryActivityEvents } from "@/core/database/schemas";
import { ActivityRepository } from "@/deliveries/activity/activity.repository";
import { DeliveriesRepository } from "@/deliveries/delivery/deliveries.repository";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

describe("activity repository (integration)", () => {
  let moduleRef: TestingModule;
  let activities: ActivityRepository;
  let deliveries: DeliveriesRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      ActivityRepository,
      DeliveriesRepository,
    ]);

    activities = moduleRef.get(ActivityRepository);
    deliveries = moduleRef.get(DeliveriesRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("orders mixed events consistently across pages and decodes details", async () => {
    const { organizationId, userId, customerId } =
      await createIntegrationDeliveryOrganization();

    const delivery = await deliveries.create(organizationId, userId, {
      customerId,
      loadNumber: "LOAD-ACTIVITY-ORDER",
    });

    const requestId = randomUUID();
    const dispatchId = randomUUID();
    const start = new Date("2026-09-23T10:00:00.000Z");

    const rows = [
      {
        id: `request:${requestId}:sent`,
        deliveryId: delivery.id,
        occurredAt: start,
        actorId: null,
        details: {
          kind: "driver_request",
          requestId,
          email: "activity-reader@roadvant.test",
          action: "sent",
        },
      },
      {
        id: `dispatch:${dispatchId}:queued`,
        deliveryId: delivery.id,
        occurredAt: new Date(start.getTime() + 1000),
        actorId: null,
        details: {
          kind: "email_dispatch",
          requestId,
          status: "queued",
          failureSummary: null,
        },
      },
      {
        id: `dispatch:${dispatchId}:sent`,
        deliveryId: delivery.id,
        occurredAt: new Date(start.getTime() + 2000),
        actorId: null,
        details: {
          kind: "email_dispatch",
          requestId,
          status: "sent",
          failureSummary: null,
        },
      },
      {
        id: "milestone:activity-order",
        deliveryId: delivery.id,
        occurredAt: new Date(start.getTime() + 3000),
        actorId: null,
        details: {
          kind: "milestone",
          stopId: randomUUID(),
          stopLabel: "",
          milestone: "arrival",
          oldValue: null,
          newValue: "2026-09-23T09:30:00.000Z",
        },
      },
      {
        id: "tie:a",
        deliveryId: delivery.id,
        occurredAt: new Date(start.getTime() + 4000),
        actorId: null,
        details: {
          kind: "driver_request",
          requestId,
          email: "activity-reader@roadvant.test",
          action: "accepted",
        },
      },
      {
        id: "tie:z",
        deliveryId: delivery.id,
        occurredAt: new Date(start.getTime() + 4000),
        actorId: null,
        details: {
          kind: "driver_request",
          requestId,
          email: "activity-reader@roadvant.test",
          action: "declined",
        },
      },
    ] satisfies (typeof deliveryActivityEvents.$inferInsert)[];

    await db.insert(deliveryActivityEvents).values(rows);

    const [first, second, third] = await Promise.all([
      activities.list(delivery.id, 1, 2, true),
      activities.list(delivery.id, 2, 2, true),
      activities.list(delivery.id, 3, 2, true),
    ]);

    expect(first.events.map((event) => event.id)).toEqual(["tie:z", "tie:a"]);

    expect(second.events.map((event) => event.id)).toEqual([
      "milestone:activity-order",
      `dispatch:${dispatchId}:sent`,
    ]);

    expect(third.events.map((event) => event.id)).toEqual([
      `dispatch:${dispatchId}:queued`,
      `request:${requestId}:sent`,
    ]);

    expect([first.total, second.total, third.total]).toEqual([6, 6, 6]);

    const allIds = [...first.events, ...second.events, ...third.events].map(
      (event) => event.id
    );

    expect(new Set(allIds).size).toBe(6);

    expect(allIds.toSorted()).toEqual(
      [
        `request:${requestId}:sent`,
        `dispatch:${dispatchId}:queued`,
        `dispatch:${dispatchId}:sent`,
        "milestone:activity-order",
        "tie:a",
        "tie:z",
      ].toSorted()
    );

    expect(second.events[0]).toMatchObject({
      kind: "milestone",
      stopLabel: "",
      oldValue: null,
      newValue: "2026-09-23T09:30:00.000Z",
    });

    expect(second.events[1]).toMatchObject({
      kind: "email_dispatch",
      requestId,
      status: "sent",
      failureSummary: null,
    });
  });

  it("preserves the total for empty and out-of-range pages", async () => {
    const { organizationId, userId, customerId } =
      await createIntegrationDeliveryOrganization();

    const emptyDelivery = await deliveries.create(organizationId, userId, {
      customerId,
      loadNumber: "LOAD-ACTIVITY-EMPTY",
    });

    const populatedDelivery = await deliveries.create(organizationId, userId, {
      customerId,
      loadNumber: "LOAD-ACTIVITY-OUT-OF-RANGE",
    });

    const requestId = randomUUID();

    await db.insert(deliveryActivityEvents).values({
      id: `request:${requestId}:sent`,
      deliveryId: populatedDelivery.id,
      occurredAt: new Date("2026-09-23T10:00:00.000Z"),
      actorId: null,
      details: {
        kind: "driver_request",
        requestId,
        email: "activity-page@roadvant.test",
        action: "sent",
      },
    });

    const emptyPage = await activities.list(emptyDelivery.id, 1, 5, true);

    const outOfRangePage = await activities.list(
      populatedDelivery.id,
      2,
      1,
      true
    );

    expect(emptyPage).toEqual({ events: [], total: 0 });
    expect(outOfRangePage).toEqual({ events: [], total: 1 });
  });

  it("leaves carrier pay out of the page and its total when asked", async () => {
    const { organizationId, userId, customerId } =
      await createIntegrationDeliveryOrganization();

    const delivery = await deliveries.create(organizationId, userId, {
      customerId,
      loadNumber: "LOAD-ACTIVITY-CARRIER-PAY",
    });

    const occurredAt = new Date("2026-09-23T10:00:00.000Z");
    const stopId = randomUUID();

    const charge = (party: "receivable" | "payable") => ({
      kind: "accessorial" as const,
      accessorialId: randomUUID(),
      accessorialKind: "detention" as const,
      party,
      action: "approved" as const,
      stopId,
      stopLabel: "Dallas",
      minutes: 90,
      amountCents: 7500,
      currency: "USD",
      note: null,
    });

    await db.insert(deliveryActivityEvents).values([
      {
        id: "carrier-rate",
        deliveryId: delivery.id,
        occurredAt,
        actorId: null,
        details: {
          kind: "carrier_rate" as const,
          rateCents: 200_000,
          previousRateCents: null,
        },
      },
      {
        id: "payable",
        deliveryId: delivery.id,
        occurredAt,
        actorId: null,
        details: charge("payable"),
      },
      {
        id: "receivable",
        deliveryId: delivery.id,
        occurredAt,
        actorId: null,
        details: charge("receivable"),
      },
    ]);

    const withoutPay = await activities.list(delivery.id, 1, 10, false);
    const withPay = await activities.list(delivery.id, 1, 10, true);

    expect(withoutPay.events.map(({ id }) => id)).toEqual(["receivable"]);
    expect(withoutPay.total).toBe(1);
    expect(withPay.total).toBe(3);
  });
});
