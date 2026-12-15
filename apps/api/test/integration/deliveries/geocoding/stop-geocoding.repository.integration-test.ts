import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import { deliveryStops } from "@/core/database/schemas";
import { DeliveriesRepository } from "@/deliveries/delivery/deliveries.repository";
import { StopGeocodingRepository } from "@/deliveries/geocoding/stop-geocoding.repository";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

const address = {
  street: "1 Main",
  city: "Skopje",
  region: null,
  postalCode: null,
  country: "MK",
};

async function readStop(stopId: string) {
  const [stop] = await db
    .select()
    .from(deliveryStops)
    .where(eq(deliveryStops.id, stopId));

  return stop;
}

describe("stop geocoding repository (integration)", () => {
  let moduleRef: TestingModule;
  let deliveries: DeliveriesRepository;
  let geocoding: StopGeocodingRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveriesRepository,
      StopGeocodingRepository,
    ]);

    deliveries = moduleRef.get(DeliveriesRepository);
    geocoding = moduleRef.get(StopGeocodingRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  async function createPendingStop() {
    const { organizationId, userId, customerId } =
      await createIntegrationDeliveryOrganization();

    const delivery = await deliveries.create(organizationId, userId, {
      customerId,
      loadNumber: `LOAD-${crypto.randomUUID()}`,
      stops: [{ type: "pickup", ...address, timeZone: "UTC" }],
    });

    const [stopId] = await geocoding.findPendingStopIds(delivery.id);

    if (!stopId) {
      throw new Error("Pending stop fixture was not created");
    }

    return stopId;
  }

  it("records coordinates without touching the stop's edit time", async () => {
    const stopId = await createPendingStop();
    const before = await readStop(stopId);

    await geocoding.recordLookup(stopId, address, {
      latitude: 41.9981,
      longitude: 21.4254,
    });

    const after = await readStop(stopId);

    expect(after).toMatchObject({
      latitude: 41.9981,
      longitude: 21.4254,
      geocodeStatus: "resolved",
    });

    expect(after?.updatedAt).toEqual(before?.updatedAt);
    expect(await geocoding.findOldestPendingStopIds(10)).toEqual([]);
  });

  it("records a miss as unresolved without coordinates", async () => {
    const stopId = await createPendingStop();

    await geocoding.recordLookup(stopId, address, null);

    expect(await readStop(stopId)).toMatchObject({
      latitude: null,
      longitude: null,
      geocodeStatus: "unresolved",
    });
  });

  it("drops a lookup for an address the broker changed meanwhile", async () => {
    const stopId = await createPendingStop();

    await db
      .update(deliveryStops)
      .set({ street: "9 Other Street" })
      .where(eq(deliveryStops.id, stopId));

    await geocoding.recordLookup(stopId, address, {
      latitude: 41.9981,
      longitude: 21.4254,
    });

    await geocoding.markFailed(stopId, address);

    expect(await readStop(stopId)).toMatchObject({
      latitude: null,
      longitude: null,
      geocodeStatus: "pending",
    });

    expect(await geocoding.findOldestPendingStopIds(10)).toEqual([stopId]);
  });

  it("ignores archived stops", async () => {
    const stopId = await createPendingStop();

    await db
      .update(deliveryStops)
      .set({ archivedAt: new Date() })
      .where(eq(deliveryStops.id, stopId));

    expect(await geocoding.findPendingAddress(stopId)).toBeNull();
    expect(await geocoding.findOldestPendingStopIds(10)).toEqual([]);
  });
});
