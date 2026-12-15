import { randomUUID } from "node:crypto";

import { RosterDriverPerformanceRepository } from "@/analytics/roster-driver-performance.repository";
import { deliveries, rosterDrivers } from "@/core/database/schemas";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../helpers/test-database";
import {
  createIntegrationCustomer,
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("roster driver performance (integration)", () => {
  let repository: RosterDriverPerformanceRepository;

  beforeAll(async () => {
    const moduleRef = await createRepositoryTestModule([
      RosterDriverPerformanceRepository,
    ]);

    repository = moduleRef.get(RosterDriverPerformanceRepository);
  });

  beforeEach(resetIntegrationDatabase);

  it("counts a driver's loads, the recent ones apart, and never cancelled or another driver's", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const customer = await createIntegrationCustomer(
      owner.organizationId,
      owner.userId
    );

    const [driver, other] = await db
      .insert(rosterDrivers)
      .values(
        ["Maya", "Ray"].map((name) => ({
          organizationId: owner.organizationId,
          createdBy: owner.userId,
          name,
          email: `${randomUUID()}@roster.test`,
        }))
      )
      .returning();

    if (!driver || !other) {
      throw new Error("Roster driver fixtures were not created");
    }

    const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

    const loads = [
      { driver, status: "completed", createdAt: daysAgo(2) },
      { driver, status: "active", createdAt: daysAgo(29) },
      // Too old to be recent, still one of the driver's loads.
      { driver, status: "completed", createdAt: daysAgo(31) },
      { driver, status: "cancelled", createdAt: daysAgo(1) },
      { driver: other, status: "completed", createdAt: daysAgo(1) },
    ] as const;

    await db.insert(deliveries).values(
      loads.map((load, index) => ({
        organizationId: owner.organizationId,
        customerId: customer.id,
        createdBy: owner.userId,
        loadNumber: `DRV-PERF-${index}`,
        rosterDriverId: load.driver.id,
        status: load.status,
        createdAt: load.createdAt,
        completedAt: load.status === "completed" ? load.createdAt : null,
      }))
    );

    const counts = await repository.loadCounts({
      organizationId: owner.organizationId,
      rosterDriverId: driver.id,
      customerScope: ALL_CUSTOMERS_SCOPE,
    });

    expect(counts).toMatchObject({ total: 3, completed: 2, last30Days: 2 });
    expect(counts.lastLoadAt).toStrictEqual(loads[0].createdAt);
  });
});
