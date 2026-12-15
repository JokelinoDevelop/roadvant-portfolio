import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import { AnalyticsRepository } from "@/analytics/analytics.repository";
import { AnalyticsService } from "@/analytics/analytics.service";
import {
  customers as customersTable,
  deliveries,
  deliveryStops,
  driverRequests,
  members,
  rosterDrivers,
  organizations,
  teamCustomers,
  teamMembers,
  teams,
  users,
} from "@/core/database/schemas";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../helpers/test-database";
import {
  createIntegrationCustomer,
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

const MILE_METERS = 1609.344;
const NOVEMBER = { from: "2026-11-01", to: "2026-11-30" };

type StopFixture = {
  appointmentEnd?: string;
  arrivedAt?: string;
  departedAt?: string;
  archived?: boolean;
  locationName?: string;
  city?: string;
  region?: string;
};

/** Arrives at the appointment end, so it sits exactly on the on-time boundary. */
const AT_BOUNDARY: StopFixture = {
  appointmentEnd: "2026-11-10T16:00:00Z",
  arrivedAt: "2026-11-10T16:00:00Z",
};

describe("analytics (integration)", () => {
  let moduleRef: TestingModule;
  let analytics: AnalyticsService;
  let owner: Awaited<ReturnType<typeof createIntegrationDeliveryOrganization>>;
  let driverId: string;
  let sequence: number;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      AnalyticsRepository,
      AnalyticsService,
    ]);

    analytics = moduleRef.get(AnalyticsService);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    owner = await createIntegrationDeliveryOrganization();
    sequence = 0;

    const [driver] = await db
      .insert(users)
      .values({ name: "Dana Driver", email: "dana@analytics.test" })
      .returning();

    if (!driver) {
      throw new Error("Missing driver fixture");
    }

    driverId = driver.id;
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  async function delivery(options: {
    rateCents?: number;
    carrierRateCents?: number;
    completedAt?: string;
    status?: "completed" | "cancelled" | "active";
    miles?: number;
    stops?: StopFixture[];
    organization?: typeof owner;
    customerId?: string;
    driver?: string | null;
  }) {
    sequence += 1;
    const org = options.organization ?? owner;
    const status = options.status ?? "completed";

    const [created] = await db
      .insert(deliveries)
      .values({
        organizationId: org.organizationId,
        customerId: options.customerId ?? org.customerId,
        createdBy: org.userId,
        loadNumber: `AN-${sequence}`,
        status,
        completedAt: options.completedAt ? new Date(options.completedAt) : null,
        cancelledAt:
          status === "cancelled" && options.completedAt
            ? new Date(options.completedAt)
            : null,
        rateCents: options.rateCents ?? null,
        carrierRateCents: options.carrierRateCents ?? null,
        drivingDistanceMeters:
          options.miles === undefined
            ? null
            : Math.round(options.miles * MILE_METERS),
      })
      .returning();

    if (!created) {
      throw new Error("Missing delivery fixture");
    }

    const stops = options.stops ?? [];

    if (stops.length > 0) {
      await db.insert(deliveryStops).values(
        stops.map((stop, position) => ({
          deliveryId: created.id,
          position: stop.archived ? position + 10 : position,
          type: position === 0 ? ("pickup" as const) : ("dropoff" as const),
          timeZone: "America/Chicago",
          appointmentEnd: stop.appointmentEnd
            ? new Date(stop.appointmentEnd)
            : null,
          arrivedAt: stop.arrivedAt ? new Date(stop.arrivedAt) : null,
          departedAt: stop.departedAt ? new Date(stop.departedAt) : null,
          archivedAt: stop.archived ? new Date() : null,
          locationName: stop.locationName ?? null,
          city: stop.city ?? null,
          region: stop.region ?? null,
        }))
      );
    }

    if (options.driver !== null) {
      await db.insert(driverRequests).values({
        deliveryId: created.id,
        senderId: org.userId,
        email: "dana@analytics.test",
        state: "accepted",
        matchedUserId: options.driver ?? driverId,
        acceptedAt: new Date("2026-11-01T12:00:00Z"),
      });
    }

    return created;
  }

  const report = (range = NOVEMBER) =>
    analytics.getReport(owner.organizationId, ALL_CUSTOMERS_SCOPE, range, true);

  it("treats arriving exactly at the appointment end as on time and one second later as late", async () => {
    await delivery({
      completedAt: "2026-11-10T20:00:00Z",
      stops: [
        AT_BOUNDARY,
        {
          appointmentEnd: "2026-11-10T16:00:00Z",
          arrivedAt: "2026-11-10T16:00:01Z",
        },
      ],
    });

    const { summary } = await report();

    expect(summary.pickup.onTime).toMatchObject({
      onTime: 1,
      late: 0,
      percent: 100,
    });

    expect(summary.dropoff.onTime).toMatchObject({
      onTime: 0,
      late: 1,
      percent: 0,
    });
  });

  it("excludes stops without a window or arrival from the percentage and counts them separately", async () => {
    await delivery({
      completedAt: "2026-11-10T20:00:00Z",
      stops: [AT_BOUNDARY, { arrivedAt: "2026-11-10T16:00:00Z" }],
    });

    await delivery({
      completedAt: "2026-11-11T20:00:00Z",
      stops: [{ appointmentEnd: "2026-11-11T16:00:00Z" }, {}],
    });

    const { summary } = await report();

    expect(summary.pickup.onTime).toEqual({
      onTime: 1,
      late: 0,
      noData: 1,
      percent: 100,
    });

    expect(summary.dropoff.onTime).toEqual({
      onTime: 0,
      late: 0,
      noData: 2,
      percent: null,
    });
  });

  it("averages dwell and flags only stops dwelling longer than two hours", async () => {
    await delivery({
      completedAt: "2026-11-10T20:00:00Z",
      stops: [
        {
          arrivedAt: "2026-11-10T10:00:00Z",
          departedAt: "2026-11-10T12:00:00Z",
        },
        {
          arrivedAt: "2026-11-10T14:00:00Z",
          departedAt: "2026-11-10T16:00:01Z",
        },
      ],
    });

    const { summary } = await report();

    expect(summary.pickup.dwell).toEqual({ averageMinutes: 120 });
    expect(summary.dropoff.dwell.averageMinutes).toBe(120);
    expect(summary.detentionCandidates).toBe(1);
  });

  it("buckets completions on the organization's calendar, not UTC", async () => {
    // 05:30Z on 2 Mar is 23:30 on 1 Mar in America/Chicago (UTC-6).
    await delivery({ completedAt: "2026-03-02T05:30:00Z", miles: 100 });

    const march1 = await report({ from: "2026-03-01", to: "2026-03-01" });
    const march2 = await report({ from: "2026-03-02", to: "2026-03-02" });

    expect(march1.summary.deliveries.completed).toBe(1);
    expect(march1.summary.plannedMiles).toBe(100);

    expect(march1.trend.points).toEqual([
      expect.objectContaining({ bucketStart: "2026-03-01", completed: 1 }),
    ]);

    expect(march2.summary.deliveries.completed).toBe(0);
  });

  it("keeps buckets on local days across a daylight-saving change", async () => {
    // Chicago springs forward on 8 Mar 2026: 05:30Z is 23:30 on 7 Mar (UTC-6)
    // but 05:30Z the next day is 00:30 on 9 Mar (UTC-5), not 23:30 on 8 Mar.
    await delivery({ completedAt: "2026-03-08T05:30:00Z" });
    await delivery({ completedAt: "2026-03-09T05:30:00Z" });

    const { trend } = await report({ from: "2026-03-07", to: "2026-03-09" });

    expect(
      trend.points.map(({ bucketStart, completed }) => [bucketStart, completed])
    ).toEqual([
      ["2026-03-07", 1],
      ["2026-03-08", 0],
      ["2026-03-09", 1],
    ]);
  });

  it("follows the organization time zone when it changes", async () => {
    await db
      .update(organizations)
      .set({ timeZone: "Pacific/Auckland" })
      .where(eq(organizations.id, owner.organizationId));

    // 05:30Z on 2 Mar is 18:30 on 2 Mar in Auckland (UTC+13 in March).
    await delivery({ completedAt: "2026-03-02T05:30:00Z" });

    const { summary, range } = await report({
      from: "2026-03-02",
      to: "2026-03-02",
    });

    expect(range.timeZone).toBe("Pacific/Auckland");
    expect(summary.deliveries.completed).toBe(1);
  });

  it("trends weekly with zero-filled buckets for ranges over 31 days", async () => {
    await delivery({ completedAt: "2026-11-10T20:00:00Z" });

    const { trend } = await report({ from: "2026-11-01", to: "2026-12-06" });

    expect(trend.granularity).toBe("week");
    // 1 Nov 2026 is a Sunday: first bucket is Monday 26 Oct.
    expect(trend.points[0]?.bucketStart).toBe("2026-10-26");

    expect(
      trend.points.find((p) => p.bucketStart === "2026-11-09")?.completed
    ).toBe(1);

    expect(
      trend.points.find((p) => p.bucketStart === "2026-11-16")?.completed
    ).toBe(0);
  });

  it("ignores archived stops, other organizations and loads completed outside the range", async () => {
    const other = await createIntegrationDeliveryOrganization();

    await delivery({
      completedAt: "2026-11-10T20:00:00Z",
      stops: [
        AT_BOUNDARY,
        {},
        {
          appointmentEnd: "2026-11-10T16:00:00Z",
          arrivedAt: "2026-11-11T16:00:00Z",
          archived: true,
        },
      ],
    });

    await delivery({
      completedAt: "2026-11-10T20:00:00Z",
      organization: other,
      stops: [AT_BOUNDARY, AT_BOUNDARY],
    });

    await delivery({
      completedAt: "2026-12-02T20:00:00Z",
      stops: [AT_BOUNDARY, AT_BOUNDARY],
    });

    const { summary } = await report();

    expect(summary.deliveries.completed).toBe(1);
    expect(summary.pickup.onTime).toMatchObject({ onTime: 1, late: 0 });

    expect(summary.dropoff.onTime).toMatchObject({
      onTime: 0,
      late: 0,
      noData: 1,
    });
  });

  it("counts cancellations in range and loads active right now", async () => {
    await delivery({
      status: "cancelled",
      completedAt: "2026-11-05T20:00:00Z",
      driver: null,
    });

    await delivery({
      status: "cancelled",
      completedAt: "2026-10-05T20:00:00Z",
      driver: null,
    });

    await delivery({ status: "active" });

    const { summary } = await report();

    expect(summary.deliveries).toEqual({
      completed: 0,
      cancelled: 1,
      active: 1,
    });
  });

  it("breaks results down by driver and customer, skipping loads without a driver", async () => {
    await delivery({
      completedAt: "2026-11-10T20:00:00Z",
      miles: 250,
      stops: [
        AT_BOUNDARY,
        {
          appointmentEnd: "2026-11-10T16:00:00Z",
          arrivedAt: "2026-11-10T17:00:00Z",
          departedAt: "2026-11-10T20:30:00Z",
        },
      ],
    });

    await delivery({
      completedAt: "2026-11-11T20:00:00Z",
      miles: 50,
      driver: null,
    });

    const { drivers, customers } = await report();

    expect(drivers).toEqual([
      {
        driverId,
        name: "Dana Driver",
        rosterDriverId: null,
        completed: 1,
        onTimePercent: 50,
        averageDwellMinutes: 210,
        plannedMiles: 250,
      },
    ]);

    expect(customers).toEqual([
      expect.objectContaining({
        customerId: owner.customerId,
        completed: 2,
        onTimePercent: 50,
        detentionCandidates: 1,
      }),
    ]);
  });

  it("names a driver account on the roster by its roster entry, in this organization only", async () => {
    const other = await createIntegrationDeliveryOrganization();

    const [rosterEntry] = await db
      .insert(rosterDrivers)
      .values({
        organizationId: owner.organizationId,
        createdBy: owner.userId,
        name: "Dana Morales",
        email: "dana@analytics.test",
      })
      .returning();

    // The same person on another organization's roster must not leak in.
    await db.insert(rosterDrivers).values({
      organizationId: other.organizationId,
      createdBy: other.userId,
      name: "Someone Else",
      email: "dana@analytics.test",
    });

    await delivery({ completedAt: "2026-11-10T20:00:00Z", miles: 100 });
    await delivery({ completedAt: "2026-11-11T20:00:00Z", miles: 50 });

    const { drivers } = await report();

    expect(drivers).toEqual([
      expect.objectContaining({
        driverId,
        name: "Dana Morales",
        rosterDriverId: rosterEntry?.id,
        completed: 2,
      }),
    ]);
  });

  it("attributes a load only to its accepted driver, ignoring earlier revoked requests", async () => {
    const [previousDriver] = await db
      .insert(users)
      .values({ name: "Rory Revoked", email: "rory@analytics.test" })
      .returning();

    if (!previousDriver) {
      throw new Error("Missing previous driver fixture");
    }

    const load = await delivery({
      completedAt: "2026-11-10T20:00:00Z",
      miles: 100,
      stops: [AT_BOUNDARY, AT_BOUNDARY],
    });

    await db.insert(driverRequests).values({
      deliveryId: load.id,
      senderId: owner.userId,
      email: "rory@analytics.test",
      state: "revoked",
      matchedUserId: previousDriver.id,
      revokedAt: new Date("2026-11-01T10:00:00Z"),
    });

    const { summary, drivers, customers } = await report();

    expect(drivers).toEqual([
      expect.objectContaining({ driverId, completed: 1, plannedMiles: 100 }),
    ]);

    expect(customers).toEqual([expect.objectContaining({ completed: 1 })]);
    expect(summary.pickup.onTime).toMatchObject({ onTime: 1, late: 0 });
    expect(summary.dropoff.onTime).toMatchObject({ onTime: 1, late: 0 });
  });

  it("keeps each driver's and customer's figures in their own row", async () => {
    const [secondDriver] = await db
      .insert(users)
      .values({ name: "Sam Second", email: "sam@analytics.test" })
      .returning();

    const [secondCustomer] = await db
      .insert(customersTable)
      .values({
        organizationId: owner.organizationId,
        name: "Beta Foods",
        createdBy: owner.userId,
      })
      .returning();

    if (!secondDriver || !secondCustomer) {
      throw new Error("Missing breakdown fixtures");
    }

    await delivery({
      completedAt: "2026-11-10T20:00:00Z",
      miles: 100,
      stops: [AT_BOUNDARY, AT_BOUNDARY],
    });

    await delivery({
      completedAt: "2026-11-11T20:00:00Z",
      miles: 40,
      customerId: secondCustomer.id,
      driver: secondDriver.id,
      stops: [
        {
          appointmentEnd: "2026-11-11T16:00:00Z",
          arrivedAt: "2026-11-11T17:00:00Z",
        },
        {},
      ],
    });

    await delivery({
      completedAt: "2026-11-12T20:00:00Z",
      miles: 10,
      customerId: secondCustomer.id,
      driver: null,
      stops: [AT_BOUNDARY],
    });

    const { summary, drivers, customers } = await report();

    expect(summary.deliveries.completed).toBe(3);
    expect(summary.plannedMiles).toBe(150);

    expect(drivers).toHaveLength(2);

    expect(drivers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          driverId,
          completed: 1,
          onTimePercent: 100,
          plannedMiles: 100,
        }),
        expect.objectContaining({
          driverId: secondDriver.id,
          name: "Sam Second",
          completed: 1,
          onTimePercent: 0,
          plannedMiles: 40,
        }),
      ])
    );

    expect(customers).toHaveLength(2);

    expect(customers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          customerId: owner.customerId,
          completed: 1,
          onTimePercent: 100,
        }),
        expect.objectContaining({
          customerId: secondCustomer.id,
          name: "Beta Foods",
          completed: 2,
          // The driverless load's on-time pickup counts for the customer only.
          onTimePercent: 50,
        }),
      ])
    );
  });

  it("counts only the viewer's customers for a member who sees their teams' customers", async () => {
    const otherCustomer = await createIntegrationCustomer(
      owner.organizationId,
      owner.userId
    );

    await delivery({
      completedAt: "2026-11-10T20:00:00Z",
      miles: 100,
      stops: [AT_BOUNDARY],
    });

    await delivery({ status: "active", driver: null });

    await delivery({
      completedAt: "2026-11-12T20:00:00Z",
      miles: 900,
      customerId: otherCustomer.id,
      stops: [
        {
          appointmentEnd: "2026-11-12T16:00:00Z",
          arrivedAt: "2026-11-12T18:00:00Z",
        },
      ],
    });

    await delivery({
      status: "cancelled",
      completedAt: "2026-11-13T20:00:00Z",
      customerId: otherCustomer.id,
      driver: null,
    });

    const [team] = await db
      .insert(teams)
      .values({
        organizationId: owner.organizationId,
        name: "Own desk",
        createdBy: owner.userId,
      })
      .returning({ id: teams.id });

    if (!team) {
      throw new Error("Missing team fixture");
    }

    await db.insert(teamCustomers).values({
      organizationId: owner.organizationId,
      teamId: team.id,
      customerId: owner.customerId,
    });

    await db.insert(members).values({
      organizationId: owner.organizationId,
      userId: owner.userId,
      role: "broker",
    });

    await db.insert(teamMembers).values({
      organizationId: owner.organizationId,
      teamId: team.id,
      userId: owner.userId,
    });

    const restricted = await analytics.getReport(
      owner.organizationId,
      {
        kind: "teams",
        organizationId: owner.organizationId,
        userId: owner.userId,
      },
      NOVEMBER,
      true
    );

    const everything = await report();

    expect(everything.summary.deliveries).toEqual({
      completed: 2,
      cancelled: 1,
      active: 1,
    });

    expect(restricted.summary.deliveries).toEqual({
      completed: 1,
      cancelled: 0,
      active: 1,
    });

    expect(restricted.customers).toEqual([
      expect.objectContaining({ customerId: owner.customerId, completed: 1 }),
    ]);

    expect(restricted.drivers).toEqual([
      expect.objectContaining({ driverId, completed: 1, plannedMiles: 100 }),
    ]);
  });

  describe("lanes, late loads, hotspots and the previous range", () => {
    const ontario = { city: "Ontario", region: "CA" };
    const phoenix = { city: "Phoenix", region: "AZ" };

    const late = {
      appointmentEnd: "2026-11-10T16:00:00Z",
      arrivedAt: "2026-11-10T16:30:00Z",
    };

    it("groups loads by first pickup city and last drop-off city, busiest first, leaving out loads without a city", async () => {
      await delivery({
        completedAt: "2026-11-10T20:00:00Z",
        rateCents: 100_000,
        carrierRateCents: 60_000,
        stops: [
          { ...ontario, ...AT_BOUNDARY },
          { city: "Tucson", region: "AZ", ...AT_BOUNDARY },
          { ...phoenix, ...late },
        ],
      });

      await delivery({
        completedAt: "2026-11-11T20:00:00Z",
        rateCents: 50_000,
        carrierRateCents: 40_000,
        stops: [
          { ...ontario, ...AT_BOUNDARY },
          { ...phoenix, ...AT_BOUNDARY },
        ],
      });

      await delivery({
        completedAt: "2026-11-12T20:00:00Z",
        stops: [
          { city: "Dallas", region: "TX", ...AT_BOUNDARY },
          { city: "Aurora", region: "CO", ...AT_BOUNDARY },
        ],
      });

      await delivery({
        completedAt: "2026-11-12T20:00:00Z",
        stops: [{ ...ontario, ...AT_BOUNDARY }, AT_BOUNDARY],
      });

      const { lanes } = await report();

      expect(lanes).toEqual([
        {
          origin: ontario,
          destination: phoenix,
          completed: 2,
          // 4 of the 5 stops on the two loads were on time.
          onTimePercent: 80,
          averageDwellMinutes: null,
          detentionCandidates: 0,
          marginCents: 50_000,
        },
        expect.objectContaining({
          origin: { city: "Dallas", region: "TX" },
          destination: { city: "Aurora", region: "CO" },
          completed: 1,
        }),
      ]);
    });

    it("counts completed loads with any late current stop per trend day", async () => {
      await delivery({
        completedAt: "2026-11-10T20:00:00Z",
        stops: [AT_BOUNDARY, late],
      });

      await delivery({
        completedAt: "2026-11-10T21:00:00Z",
        stops: [AT_BOUNDARY, AT_BOUNDARY, { ...late, archived: true }],
      });

      const { trend } = await report();

      const day = trend.points.find(
        (point) => point.bucketStart === "2026-11-10"
      );

      expect(day).toMatchObject({ completed: 2, lateLoads: 1 });
    });

    it("names the place with the most late drop-offs and the most detention", async () => {
      const aurora = {
        locationName: "Aurora DC",
        city: "Aurora",
        region: "CO",
      };

      const longWait = {
        arrivedAt: "2026-11-10T12:00:00Z",
        departedAt: "2026-11-10T15:00:00Z",
      };

      await delivery({
        completedAt: "2026-11-10T20:00:00Z",
        stops: [
          { ...aurora, ...late },
          { ...aurora, ...late },
        ],
      });

      await delivery({
        completedAt: "2026-11-11T20:00:00Z",
        stops: [
          { locationName: "Sonoran Grocery", city: "Phoenix", ...longWait },
          { locationName: "Sonoran Grocery", city: "Phoenix", ...longWait },
        ],
      });

      const { hotspots } = await report();

      // The late pickup at Aurora does not count as a late drop-off.
      expect(hotspots.lateDropoff).toEqual({
        name: "Aurora DC",
        city: "Aurora",
        region: "CO",
        count: 1,
      });

      expect(hotspots.detention).toEqual({
        name: "Sonoran Grocery",
        city: "Phoenix",
        region: null,
        count: 2,
      });
    });

    it("has no hotspots when nothing was late or detained", async () => {
      await delivery({
        completedAt: "2026-11-10T20:00:00Z",
        stops: [AT_BOUNDARY, AT_BOUNDARY],
      });

      const { hotspots } = await report();

      expect(hotspots).toEqual({ lateDropoff: null, detention: null });
    });

    it("compares with the range of the same length just before", async () => {
      await delivery({
        completedAt: "2026-10-02T18:00:00Z",
        rateCents: 10_000,
        stops: [AT_BOUNDARY, late],
      });

      // October 1 is 31 days before November 1: outside a 30-day previous range.
      await delivery({ completedAt: "2026-10-01T18:00:00Z" });
      await delivery({ completedAt: "2026-11-05T18:00:00Z" });

      const { summary } = await report();

      expect(summary.previous).toEqual({
        from: "2026-10-02",
        to: "2026-10-31",
        completed: 1,
        pickupOnTimePercent: 100,
        dropoffOnTimePercent: 0,
        financials: {
          revenueCents: 10_000,
          carrierCostCents: 0,
          marginCents: null,
          marginLoadCount: 0,
        },
      });
    });

    it("leaves money out of the previous range for actors who cannot see carrier pay", async () => {
      const { summary } = await analytics.getReport(
        owner.organizationId,
        ALL_CUSTOMERS_SCOPE,
        NOVEMBER,
        false
      );

      expect(summary.previous?.financials).toBeNull();
    });
  });
});
