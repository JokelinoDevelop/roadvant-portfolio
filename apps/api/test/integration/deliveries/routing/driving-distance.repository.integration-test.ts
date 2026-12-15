import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import { deliveries, deliveryStops } from "@/core/database/schemas";
import { DeliveriesRepository } from "@/deliveries/delivery/deliveries.repository";
import { DrivingDistanceRepository } from "@/deliveries/routing/driving-distance.repository";
import { routeKey } from "@/deliveries/routing/route-key";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

const atlanta = { latitude: 33.734, longitude: -84.559 };
const joliet = { latitude: 41.5, longitude: -88.13 };

describe("driving distance repository (integration)", () => {
  let moduleRef: TestingModule;
  let deliveriesRepository: DeliveriesRepository;
  let distances: DrivingDistanceRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveriesRepository,
      DrivingDistanceRepository,
    ]);

    deliveriesRepository = moduleRef.get(DeliveriesRepository);
    distances = moduleRef.get(DrivingDistanceRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  async function createRoutedDelivery() {
    const { organizationId, userId, customerId } =
      await createIntegrationDeliveryOrganization();

    const delivery = await deliveriesRepository.create(organizationId, userId, {
      customerId,
      loadNumber: `LOAD-${crypto.randomUUID()}`,
      stops: [
        { type: "pickup", locationName: "Origin", timeZone: "UTC" },
        { type: "dropoff", locationName: "Destination", timeZone: "UTC" },
      ],
    });

    const stops = await db
      .select({ id: deliveryStops.id })
      .from(deliveryStops)
      .where(eq(deliveryStops.deliveryId, delivery.id))
      .orderBy(deliveryStops.position);

    await Promise.all(
      [atlanta, joliet].map((point, index) =>
        db
          .update(deliveryStops)
          .set({ ...point, geocodeStatus: "resolved" })
          .where(eq(deliveryStops.id, stops[index]?.id ?? ""))
      )
    );

    return delivery.id;
  }

  it("stores a distance only for the delivery's current route", async () => {
    const deliveryId = await createRoutedDelivery();
    const current = routeKey([atlanta, joliet]) ?? "";
    const outdated = routeKey([joliet, atlanta]) ?? "";

    const route = {
      distanceMeters: 1_152_000,
      durationSeconds: 41_000,
      legDistancesMeters: [1_152_000],
    };

    expect(await distances.recordIfCurrent(deliveryId, outdated, route)).toBe(
      false
    );

    expect(await distances.recordIfCurrent(deliveryId, current, route)).toBe(
      true
    );

    const [stored] = await db
      .select({
        meters: deliveries.drivingDistanceMeters,
        legs: deliveries.drivingLegDistancesMeters,
        durationSeconds: deliveries.drivingDurationSeconds,
        key: deliveries.drivingDistanceRouteKey,
      })
      .from(deliveries)
      .where(eq(deliveries.id, deliveryId));

    expect(stored).toStrictEqual({
      meters: 1_152_000,
      legs: [1_152_000],
      durationSeconds: 41_000,
      key: current,
    });
  });

  it("sweeps a placed route until its distance matches, using the same key as the worker", async () => {
    const deliveryId = await createRoutedDelivery();

    expect(await distances.findOpenDeliveriesNeedingDistance(10)).toStrictEqual(
      [deliveryId]
    );

    await distances.recordIfCurrent(
      deliveryId,
      routeKey([atlanta, joliet]) ?? "",
      {
        distanceMeters: 1_152_000,
        durationSeconds: 41_000,
        legDistancesMeters: [1_152_000],
      }
    );

    expect(await distances.findOpenDeliveriesNeedingDistance(10)).toStrictEqual(
      []
    );
  });

  it("sweeps a distance stored before leg distances were recorded", async () => {
    const deliveryId = await createRoutedDelivery();

    await db
      .update(deliveries)
      .set({
        drivingDistanceMeters: 1_152_000,
        drivingDistanceRouteKey: routeKey([atlanta, joliet]),
      })
      .where(eq(deliveries.id, deliveryId));

    expect(await distances.findOpenDeliveriesNeedingDistance(10)).toStrictEqual(
      [deliveryId]
    );
  });

  it("sweeps a route stored before its drive time was recorded", async () => {
    const deliveryId = await createRoutedDelivery();

    await db
      .update(deliveries)
      .set({
        drivingDistanceMeters: 1_152_000,
        drivingLegDistancesMeters: [1_152_000],
        drivingDistanceRouteKey: routeKey([atlanta, joliet]),
      })
      .where(eq(deliveries.id, deliveryId));

    expect(await distances.findOpenDeliveriesNeedingDistance(10)).toStrictEqual(
      [deliveryId]
    );
  });
});
