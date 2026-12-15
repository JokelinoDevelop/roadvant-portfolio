import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import { rosterDrivers } from "@/core/database/schemas";
import { GeocodingScheduler } from "@/core/geocoding/geocoding.scheduler";
import { RosterDriverHomeGeocodingRepository } from "@/roster-drivers/home-base/roster-driver-home-geocoding.repository";
import { RosterDriverHomeGeocodingService } from "@/roster-drivers/home-base/roster-driver-home-geocoding.service";
import { RosterDriverPolicy } from "@/roster-drivers/policies/roster-driver.policy";
import { RosterDriversRepository } from "@/roster-drivers/roster-drivers.repository";
import { RosterDriversService } from "@/roster-drivers/roster-drivers.service";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

const homeBase = {
  street: null,
  city: "Columbus",
  region: "OH",
  postalCode: null,
  country: "US",
};

const coordinates = { latitude: 39.96, longitude: -83 };

describe("roster driver home base geocoding (integration)", () => {
  let moduleRef: TestingModule;
  let drivers: RosterDriversService;
  let geocoding: RosterDriverHomeGeocodingService;
  const schedule = vi.fn<GeocodingScheduler["schedule"]>();

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      RosterDriversService,
      RosterDriversRepository,
      RosterDriverPolicy,
      RosterDriverHomeGeocodingService,
      RosterDriverHomeGeocodingRepository,
      { provide: GeocodingScheduler, useValue: { schedule } },
    ]);

    drivers = moduleRef.get(RosterDriversService);
    geocoding = moduleRef.get(RosterDriverHomeGeocodingService);
  });

  beforeEach(async () => {
    schedule.mockReset();
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  async function homeBaseOf(organizationId: string, id: string) {
    const driver = await drivers.get(organizationId, id, ALL_CUSTOMERS_SCOPE);

    return driver.homeBase;
  }

  async function createWithHomeBase() {
    const owner = await createIntegrationDeliveryOrganization();

    const driver = await drivers.create(owner.organizationId, owner.userId, {
      name: "Maya Patel",
      email: "maya@roster.test",
      homeBase,
    });

    return { owner, driver };
  }

  it("queues a new home base and records where the geocoder placed it", async () => {
    const { owner, driver } = await createWithHomeBase();

    expect(driver.homeBase).toMatchObject({
      ...homeBase,
      geocodeStatus: "pending",
    });

    expect(schedule).toHaveBeenCalledWith("roster_driver_home", [driver.id]);

    const address = await geocoding.findPendingAddress(driver.id);

    expect(address).toStrictEqual(homeBase);

    expect(await geocoding.findOldestPendingIds(10)).toStrictEqual([driver.id]);

    await geocoding.recordLookup(driver.id, homeBase, coordinates);

    const resolved = await drivers.get(
      owner.organizationId,
      driver.id,
      ALL_CUSTOMERS_SCOPE
    );

    expect(resolved.homeBase).toMatchObject({
      ...coordinates,
      geocodeStatus: "resolved",
    });

    expect(resolved.updatedAt).toStrictEqual(driver.updatedAt);
    expect(await geocoding.findPendingAddress(driver.id)).toBeNull();
  });

  it("records a miss as unresolved and repeated failures as failed", async () => {
    const { owner, driver } = await createWithHomeBase();

    const other = await drivers.create(owner.organizationId, owner.userId, {
      name: "Other",
      email: "other@roster.test",
      homeBase,
    });

    await geocoding.recordLookup(driver.id, homeBase, null);
    await geocoding.markFailed(other.id, homeBase);

    expect(await homeBaseOf(owner.organizationId, driver.id)).toMatchObject({
      geocodeStatus: "unresolved",
      latitude: null,
    });

    expect(await homeBaseOf(owner.organizationId, other.id)).toMatchObject({
      geocodeStatus: "failed",
      latitude: null,
    });
  });

  it("resets an edited address to pending and ignores a lookup made for the old one", async () => {
    const { owner, driver } = await createWithHomeBase();

    await geocoding.recordLookup(driver.id, homeBase, coordinates);
    schedule.mockClear();

    // Profile-only edits keep the placed home base.
    await drivers.update(owner.organizationId, driver.id, ALL_CUSTOMERS_SCOPE, {
      phone: "555",
    });

    expect(await homeBaseOf(owner.organizationId, driver.id)).toMatchObject({
      geocodeStatus: "resolved",
      ...coordinates,
    });

    expect(schedule).not.toHaveBeenCalled();

    const moved = { ...homeBase, city: "Dayton" };

    const edited = await drivers.update(
      owner.organizationId,
      driver.id,
      ALL_CUSTOMERS_SCOPE,
      {
        homeBase: moved,
      }
    );

    expect(edited.homeBase).toMatchObject({
      city: "Dayton",
      geocodeStatus: "pending",
      latitude: null,
      longitude: null,
    });

    expect(schedule).toHaveBeenCalledWith("roster_driver_home", [driver.id]);

    // A lookup for the previous address must not land on the new one.
    await geocoding.recordLookup(driver.id, homeBase, coordinates);

    expect(await homeBaseOf(owner.organizationId, driver.id)).toMatchObject({
      geocodeStatus: "pending",
      latitude: null,
    });

    const removed = await drivers.update(
      owner.organizationId,
      driver.id,
      ALL_CUSTOMERS_SCOPE,
      {
        homeBase: null,
      }
    );

    expect(removed.homeBase).toBeNull();
    expect(await geocoding.findOldestPendingIds(10)).toStrictEqual([]);
  });

  it("skips archived drivers and requeues them when unarchived", async () => {
    const { owner, driver } = await createWithHomeBase();

    await drivers.archive(owner.organizationId, driver.id, ALL_CUSTOMERS_SCOPE);

    expect(await geocoding.findPendingAddress(driver.id)).toBeNull();
    expect(await geocoding.findOldestPendingIds(10)).toStrictEqual([]);

    schedule.mockClear();

    await drivers.unarchive(
      owner.organizationId,
      driver.id,
      ALL_CUSTOMERS_SCOPE
    );

    expect(schedule).toHaveBeenCalledWith("roster_driver_home", [driver.id]);
  });

  it("rejects a partial home base in the database", async () => {
    const { driver } = await createWithHomeBase();

    await expect(
      db
        .update(rosterDrivers)
        .set({ homeRegion: null })
        .where(eq(rosterDrivers.id, driver.id))
    ).rejects.toMatchObject({
      cause: { constraint: "roster_drivers_home_base_complete_check" },
    });
  });
});
