import { eq } from "drizzle-orm";

import { customerLocations } from "@/core/database/schemas";
import { CustomerLocationGeocodingRepository } from "@/customers/locations/customer-location-geocoding.repository";
import { CustomerLocationsRepository } from "@/customers/locations/customer-locations.repository";

import { db } from "../../helpers/test-database";
import {
  createIntegrationCustomer,
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

const address = {
  street: "1 Dock Rd",
  city: "Atlanta",
  region: "GA",
  postalCode: "30301",
  country: "US",
};

const pending = {
  latitude: null,
  longitude: null,
  geocodeStatus: "pending",
} as const;

describe("customer locations (integration)", () => {
  let locations: CustomerLocationsRepository;
  let geocoding: CustomerLocationGeocodingRepository;

  beforeAll(async () => {
    const moduleRef = await createRepositoryTestModule([
      CustomerLocationsRepository,
      CustomerLocationGeocodingRepository,
    ]);

    locations = moduleRef.get(CustomerLocationsRepository);
    geocoding = moduleRef.get(CustomerLocationGeocodingRepository);
  });

  beforeEach(resetIntegrationDatabase);

  function create(
    scope: { organizationId: string; customerId: string },
    name: string
  ) {
    return locations.create(
      scope,
      { name, ...address, timeZone: "America/New_York" },
      pending
    );
  }

  it("lists one customer's locations by name, archived ones last only when asked", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const scope = {
      organizationId: owner.organizationId,
      customerId: owner.customerId,
    };

    const other = await createIntegrationCustomer(
      owner.organizationId,
      owner.userId
    );

    const archived = await create(scope, "Aardvark Yard");
    await create(scope, "Main DC");
    await create(scope, "East Plant");
    await create({ ...scope, customerId: other.id }, "Other customer's DC");
    await locations.update(scope, archived.id, { archivedAt: new Date() });

    const current = await locations.list(scope, false);

    expect(current.map((row) => row.name)).toEqual(["East Plant", "Main DC"]);

    const all = await locations.list(scope, true);

    expect(all.map((row) => row.name)).toEqual([
      "East Plant",
      "Main DC",
      "Aardvark Yard",
    ]);
  });

  it("never reads or writes another organization's location", async () => {
    const owner = await createIntegrationDeliveryOrganization();
    const intruder = await createIntegrationDeliveryOrganization();

    const scope = {
      organizationId: owner.organizationId,
      customerId: owner.customerId,
    };

    const location = await create(scope, "Main DC");

    const foreignScope = {
      organizationId: intruder.organizationId,
      customerId: owner.customerId,
    };

    expect(
      await locations.findByIdForUpdate(foreignScope, location.id)
    ).toBeNull();

    expect(
      await locations.findManyForShare(foreignScope, [location.id])
    ).toEqual([]);

    expect(
      await locations.update(foreignScope, location.id, { name: "Hijacked" })
    ).toBeNull();

    // The same organization's other customer cannot reach it either.
    const sibling = await createIntegrationCustomer(
      owner.organizationId,
      owner.userId
    );

    expect(
      await locations.findManyForShare({ ...scope, customerId: sibling.id }, [
        location.id,
      ])
    ).toEqual([]);

    expect(await locations.findManyForShare(scope, [location.id])).toHaveLength(
      1
    );
  });

  it("records a lookup only for the address it was made for", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const scope = {
      organizationId: owner.organizationId,
      customerId: owner.customerId,
    };

    const moved = await create(scope, "Moved DC");
    const steady = await create(scope, "Steady DC");

    await db
      .update(customerLocations)
      .set({ street: "9 Other Rd" })
      .where(eq(customerLocations.id, moved.id));

    const coordinates = { latitude: 33.75, longitude: -84.39 };

    await geocoding.recordLookup(moved.id, address, coordinates);
    await geocoding.recordLookup(steady.id, address, coordinates);

    const rows = await db.select().from(customerLocations);
    const byId = new Map(rows.map((row) => [row.id, row]));

    expect(byId.get(moved.id)).toMatchObject(pending);

    expect(byId.get(steady.id)).toMatchObject({
      ...coordinates,
      geocodeStatus: "resolved",
      updatedAt: steady.updatedAt,
    });

    expect(await geocoding.findOldestPendingIds(10)).toEqual([moved.id]);
  });

  it("stops looking up archived locations", async () => {
    const owner = await createIntegrationDeliveryOrganization();

    const scope = {
      organizationId: owner.organizationId,
      customerId: owner.customerId,
    };

    const location = await create(scope, "Closed DC");

    await locations.update(scope, location.id, { archivedAt: new Date() });

    expect(await geocoding.findPendingAddress(location.id)).toBeNull();
    expect(await geocoding.findOldestPendingIds(10)).toEqual([]);
  });
});
