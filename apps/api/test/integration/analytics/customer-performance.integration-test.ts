import { AnalyticsRepository } from "@/analytics/analytics.repository";
import { CustomerPerformanceRepository } from "@/analytics/customer-performance.repository";
import { CustomerPerformanceService } from "@/analytics/customer-performance.service";
import { deliveries, deliveryStops } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import {
  createIntegrationCustomer,
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

type Owner = Awaited<ReturnType<typeof createIntegrationDeliveryOrganization>>;

describe("customer performance (integration)", () => {
  let performance: CustomerPerformanceService;
  let sequence = 0;

  beforeAll(async () => {
    const moduleRef = await createRepositoryTestModule([
      AnalyticsRepository,
      CustomerPerformanceRepository,
      CustomerPerformanceService,
    ]);

    performance = moduleRef.get(CustomerPerformanceService);
  });

  beforeEach(resetIntegrationDatabase);

  async function insertLoad(
    owner: Owner,
    customerId: string,
    status: "completed" | "active" | "cancelled",
    rateCents: number | null,
    {
      pickup,
      createdAt,
    }: {
      pickup?: {
        appointmentEnd: string;
        arrivedAt: string;
        departedAt: string;
      };
      createdAt?: string;
    } = {}
  ) {
    sequence += 1;

    const values: typeof deliveries.$inferInsert = {
      organizationId: owner.organizationId,
      customerId,
      createdBy: owner.userId,
      loadNumber: `PERF-${sequence}`,
      status,
      rateCents,
      completedAt:
        status === "completed" ? new Date("2026-11-05T18:00:00Z") : null,
    };

    if (createdAt) {
      values.createdAt = new Date(createdAt);
    }

    const [delivery] = await db.insert(deliveries).values(values).returning();

    if (!delivery) {
      throw new Error("Delivery fixture was not created");
    }

    if (pickup) {
      await db.insert(deliveryStops).values({
        deliveryId: delivery.id,
        position: 0,
        type: "pickup",
        timeZone: "UTC",
        appointmentEnd: new Date(pickup.appointmentEnd),
        arrivedAt: new Date(pickup.arrivedAt),
        departedAt: new Date(pickup.departedAt),
      });
    }
  }

  it("sums revenue over completed loads only and ignores other customers and tenants", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const other = await createIntegrationCustomer(
      owner.organizationId,
      owner.userId
    );

    const intruder = await createIntegrationDeliveryOrganization();

    await insertLoad(owner, owner.customerId, "completed", 150_000);
    await insertLoad(owner, owner.customerId, "completed", 2_000_000_000);
    // Unrated, in progress and cancelled loads add no revenue.
    await insertLoad(owner, owner.customerId, "completed", null);
    await insertLoad(owner, owner.customerId, "active", 90_000);
    await insertLoad(owner, owner.customerId, "cancelled", 70_000);
    await insertLoad(owner, other.id, "completed", 50_000);
    await insertLoad(intruder, intruder.customerId, "completed", 40_000);

    const report = await performance.getPerformance(
      owner.organizationId,
      owner.customerId,
      null,
      true
    );

    // Beyond a 32-bit integer: the sum is a bigint mapped to a number.
    expect(report.revenue).toStrictEqual([
      { currency: "USD", loads: 2, amountCents: 2_000_150_000 },
    ]);

    expect(report.loads).toMatchObject({ total: 4, completed: 3 });
  });

  it("reports no revenue entry before any completed load has a rate", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    await insertLoad(owner, owner.customerId, "completed", null);

    const report = await performance.getPerformance(
      owner.organizationId,
      owner.customerId,
      null,
      true
    );

    expect(report.revenue).toEqual([]);
  });

  it("applies the analytics stop rules to the customer's completed pickups", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    await insertLoad(owner, owner.customerId, "completed", null, {
      pickup: {
        appointmentEnd: "2026-11-05T10:00:00Z",
        arrivedAt: "2026-11-05T10:00:00Z",
        departedAt: "2026-11-05T11:00:00Z",
      },
    });

    await insertLoad(owner, owner.customerId, "completed", null, {
      pickup: {
        appointmentEnd: "2026-11-05T10:00:00Z",
        arrivedAt: "2026-11-05T10:00:01Z",
        departedAt: "2026-11-05T13:00:01Z",
      },
    });

    // An open load's stops are not counted yet.
    await insertLoad(owner, owner.customerId, "active", null, {
      pickup: {
        appointmentEnd: "2026-11-05T10:00:00Z",
        arrivedAt: "2026-11-05T12:00:00Z",
        departedAt: "2026-11-05T12:30:00Z",
      },
    });

    const report = await performance.getPerformance(
      owner.organizationId,
      owner.customerId,
      null,
      true
    );

    expect(report.pickup).toStrictEqual({
      onTimePercent: 50,
      averageDwellMinutes: 120,
    });

    expect(report.dropoff).toStrictEqual({
      onTimePercent: null,
      averageDwellMinutes: null,
    });
  });

  it("narrows every figure to the loads created in the range on the organization's calendar", async () => {
    // Organizations default to America/Chicago: UTC-5 until DST ends on
    // 1 November 2026 at 02:00, UTC-6 after.
    const owner = await createIntegrationDeliveryOrganization();

    await insertLoad(owner, owner.customerId, "completed", 300_000, {
      createdAt: "2026-11-01T04:30:00Z", // 31 October, 23:30 in Chicago
    });

    await insertLoad(owner, owner.customerId, "completed", 100_000, {
      createdAt: "2026-11-01T05:30:00Z", // 1 November, 00:30 in Chicago
      pickup: {
        appointmentEnd: "2026-11-05T10:00:00Z",
        arrivedAt: "2026-11-05T09:00:00Z",
        departedAt: "2026-11-05T10:00:00Z",
      },
    });

    await insertLoad(owner, owner.customerId, "active", 90_000, {
      createdAt: "2026-12-01T05:59:00Z", // 30 November, 23:59 in Chicago
    });

    await insertLoad(owner, owner.customerId, "completed", 500_000, {
      createdAt: "2026-12-01T06:00:00Z", // 1 December in Chicago
      pickup: {
        appointmentEnd: "2026-11-05T10:00:00Z",
        arrivedAt: "2026-11-05T11:00:00Z",
        departedAt: "2026-11-05T12:00:00Z",
      },
    });

    const report = await performance.getPerformance(
      owner.organizationId,
      owner.customerId,
      { from: "2026-11-01", to: "2026-11-30" },
      true
    );

    expect(report).toMatchObject({
      range: {
        from: "2026-11-01",
        to: "2026-11-30",
        timeZone: "America/Chicago",
      },
      loads: {
        total: 2,
        completed: 1,
        lastLoadAt: new Date("2026-12-01T05:59:00Z"),
      },
      revenue: [{ currency: "USD", loads: 1, amountCents: 100_000 }],
      pickup: { onTimePercent: 100, averageDwellMinutes: 60 },
    });
  });
});
