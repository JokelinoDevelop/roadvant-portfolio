import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import { deliveryStops } from "@/core/database/schemas";
import { DeliveriesRepository } from "@/deliveries/delivery/deliveries.repository";
import { StopPlansRepository } from "@/deliveries/stops/stop-plans.repository";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

describe("stop plans repository (integration)", () => {
  let moduleRef: TestingModule;
  let deliveries: DeliveriesRepository;
  let stops: StopPlansRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveriesRepository,
      StopPlansRepository,
    ]);

    deliveries = moduleRef.get(DeliveriesRepository);
    stops = moduleRef.get(StopPlansRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("reorders current stops without changing IDs or conflicting positions", async () => {
    const { organizationId, userId, customerId } =
      await createIntegrationDeliveryOrganization();

    const delivery = await deliveries.create(organizationId, userId, {
      customerId,
      loadNumber: "LOAD-STOPS",
      stops: [
        { type: "pickup", locationName: "Origin", timeZone: "UTC" },
        { type: "dropoff", locationName: "Destination", timeZone: "UTC" },
      ],
    });

    const [first, second] = await stops.findCurrent(delivery.id);

    if (!(first && second)) {
      throw new Error("Delivery stop fixtures were not created");
    }

    const earlier = new Date("2000-01-01T00:00:00.000Z");

    await db
      .update(deliveryStops)
      .set({ updatedAt: earlier })
      .where(eq(deliveryStops.id, first.id));

    await stops.replace(
      delivery.id,
      [first, second],
      [
        { id: second.id, type: second.type, locationName: second.locationName },
        { id: first.id, type: first.type, locationName: first.locationName },
      ]
    );

    const reordered = await stops.findCurrent(delivery.id);
    expect(reordered.map((stop) => stop.id)).toEqual([second.id, first.id]);
    expect(reordered.map((stop) => stop.position)).toEqual([0, 1]);

    expect(
      reordered.find((stop) => stop.id === first.id)?.updatedAt.getTime()
    ).toBeGreaterThan(earlier.getTime());
  });

  it("clears coordinates when an address changes and keeps them otherwise", async () => {
    const { organizationId, userId, customerId } =
      await createIntegrationDeliveryOrganization();

    const delivery = await deliveries.create(organizationId, userId, {
      customerId,
      loadNumber: "LOAD-GEOCODE",
      stops: [
        {
          type: "pickup",
          locationName: "Origin",
          street: "1 Main",
          city: "Skopje",
          country: "MK",
          timeZone: "UTC",
        },
        { type: "dropoff", locationName: "No street", timeZone: "UTC" },
      ],
    });

    const created = await stops.findCurrent(delivery.id);

    expect(created.map((stop) => stop.geocodeStatus)).toEqual([
      "pending",
      "unresolved",
    ]);

    await db
      .update(deliveryStops)
      .set({ latitude: 41.99, longitude: 21.43, geocodeStatus: "resolved" })
      .where(eq(deliveryStops.deliveryId, delivery.id));

    const [resolved, unplaced] = await stops.findCurrent(delivery.id);

    if (!(resolved && unplaced)) {
      throw new Error("Delivery stop fixtures were not created");
    }

    const resolvedItem = {
      id: resolved.id,
      type: resolved.type,
      locationName: resolved.locationName,
      street: resolved.street,
      city: resolved.city,
      country: resolved.country,
      timeZone: resolved.timeZone,
    };

    const unplacedItem = {
      id: unplaced.id,
      type: unplaced.type,
      locationName: unplaced.locationName,
      timeZone: unplaced.timeZone,
    };

    await stops.replace(
      delivery.id,
      [resolved, unplaced],
      [{ ...resolvedItem, instructions: "Gate 3" }, unplacedItem]
    );

    const [afterInstructions] = await stops.findCurrent(delivery.id);

    expect(afterInstructions).toMatchObject({
      latitude: 41.99,
      longitude: 21.43,
      geocodeStatus: "resolved",
    });

    const current = await stops.findCurrent(delivery.id);

    await stops.replace(delivery.id, current, [
      { ...resolvedItem, street: "9 Other Street" },
      unplacedItem,
    ]);

    const [afterAddressChange] = await stops.findCurrent(delivery.id);

    expect(afterAddressChange).toMatchObject({
      latitude: null,
      longitude: null,
      geocodeStatus: "pending",
    });
  });
});
