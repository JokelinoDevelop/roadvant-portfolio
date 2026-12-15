import type { TestingModule } from "@nestjs/testing";

import {
  deliveries,
  deliveryStops,
  driverRequests,
  users,
} from "@/core/database/schemas";
import { routeKey } from "@/deliveries/routing/route-key";
import { DriverStatsRepository } from "@/driver/stats/driver-stats.repository";
import { DriverStatsService } from "@/driver/stats/driver-stats.service";

import { db } from "../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

/** Mid-November in the default organization zone, America/Chicago. */
const NOW = new Date("2026-11-15T18:00:00Z");
const MILE_METERS = 1609.344;

type StopFixture = {
  appointmentEnd: string | null;
  arrivedAt: string | null;
};

const ON_TIME: StopFixture = {
  appointmentEnd: "2026-11-10T16:00:00Z",
  arrivedAt: "2026-11-10T15:30:00Z",
};

const LATE: StopFixture = {
  appointmentEnd: "2026-11-11T16:00:00Z",
  arrivedAt: "2026-11-11T17:00:00Z",
};

describe("driver stats (integration)", () => {
  let moduleRef: TestingModule;
  let stats: DriverStatsService;
  let owner: Awaited<ReturnType<typeof createIntegrationDeliveryOrganization>>;
  let driverId: string;
  let otherDriverId: string;
  let sequence: number;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DriverStatsRepository,
      DriverStatsService,
    ]);

    stats = moduleRef.get(DriverStatsService);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    owner = await createIntegrationDeliveryOrganization();

    const [driver, otherDriver] = await db
      .insert(users)
      .values([
        { name: "Driver", email: "stats@roadvant.test" },
        { name: "Other", email: "stats-other@roadvant.test" },
      ])
      .returning();

    if (!driver || !otherDriver) {
      throw new Error("Missing driver fixtures");
    }

    driverId = driver.id;
    otherDriverId = otherDriver.id;
    sequence = 0;
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  /** A completed, accepted delivery with two placed stops and a routed distance. */
  async function completedDelivery(options: {
    completedAt: string;
    miles: number;
    stops: [StopFixture, StopFixture];
    driver?: string;
    staleRoute?: boolean;
  }) {
    sequence += 1;

    const coordinates = [
      { latitude: 41.88, longitude: -87.63 },
      { latitude: 39.1, longitude: -84.51 + sequence / 1000 },
    ];

    const [delivery] = await db
      .insert(deliveries)
      .values({
        organizationId: owner.organizationId,
        customerId: owner.customerId,
        createdBy: owner.userId,
        loadNumber: `STATS-${sequence}`,
        status: "completed",
        completedAt: new Date(options.completedAt),
        drivingDistanceMeters: Math.round(options.miles * MILE_METERS),
        drivingDistanceRouteKey: options.staleRoute
          ? "stale"
          : routeKey(coordinates),
      })
      .returning();

    if (!delivery) {
      throw new Error("Missing delivery fixture");
    }

    await db.insert(deliveryStops).values(
      options.stops.map((stop, position) => ({
        deliveryId: delivery.id,
        position,
        type: position === 0 ? ("pickup" as const) : ("dropoff" as const),
        timeZone: "America/Chicago",
        ...coordinates[position],
        geocodeStatus: "resolved" as const,
        appointmentEnd: stop.appointmentEnd
          ? new Date(stop.appointmentEnd)
          : null,
        arrivedAt: stop.arrivedAt ? new Date(stop.arrivedAt) : null,
        departedAt: stop.arrivedAt ? new Date(stop.arrivedAt) : null,
      }))
    );

    await db.insert(driverRequests).values({
      deliveryId: delivery.id,
      senderId: owner.userId,
      email: "stats@roadvant.test",
      state: "accepted",
      matchedUserId: options.driver ?? driverId,
      acceptedAt: new Date("2026-11-01T12:00:00Z"),
    });
  }

  it("counts this month's completed work in the organization's time zone", async () => {
    await completedDelivery({
      completedAt: "2026-11-10T20:00:00Z",
      miles: 300,
      stops: [ON_TIME, ON_TIME],
    });

    await completedDelivery({
      completedAt: "2026-11-12T20:00:00Z",
      miles: 120,
      stops: [ON_TIME, LATE],
    });

    // 03:00 UTC on Nov 1 is still October 31 in Chicago.
    await completedDelivery({
      completedAt: "2026-11-01T03:00:00Z",
      miles: 999,
      stops: [LATE, LATE],
    });

    // Another driver's work never counts toward this driver.
    await completedDelivery({
      completedAt: "2026-11-10T20:00:00Z",
      miles: 500,
      stops: [LATE, LATE],
      driver: otherDriverId,
    });

    await expect(stats.getMonthToDate(driverId, NOW)).resolves.toEqual({
      completedDeliveries: 2,
      miles: 420,
      onTimeRate: 0.75,
    });
  });

  it("adds no miles for stale routes and skips stops without a window", async () => {
    await completedDelivery({
      completedAt: "2026-11-10T20:00:00Z",
      miles: 300,
      staleRoute: true,
      stops: [
        { appointmentEnd: null, arrivedAt: "2026-11-10T15:30:00Z" },
        LATE,
      ],
    });

    await expect(stats.getMonthToDate(driverId, NOW)).resolves.toEqual({
      completedDeliveries: 1,
      miles: 0,
      onTimeRate: 0,
    });
  });

  it("reports no on-time rate before any timed arrival", async () => {
    await expect(stats.getMonthToDate(driverId, NOW)).resolves.toEqual({
      completedDeliveries: 0,
      miles: 0,
      onTimeRate: null,
    });
  });
});
