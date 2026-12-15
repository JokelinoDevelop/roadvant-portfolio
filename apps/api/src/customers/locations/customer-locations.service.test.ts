import { beforeEach, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";
import type { MockProxy } from "vitest-mock-extended";

import type { Customer, CustomerLocation } from "@/core/database/schemas";
import { GeocodingScheduler } from "@/core/geocoding/geocoding.scheduler";
import { GeofenceShapesService } from "@/geofences/geofence-shapes.service";

import {
  CustomerLocationArchivedException,
  CustomerLocationNotFoundException,
  CustomerNotFoundException,
} from "../customer.exceptions";
import { CustomersService } from "../customers.service";
import { CustomerLocationPolicy } from "../policies/customer-location.policy";
import { CustomerLocationsRepository } from "./customer-locations.repository";
import { CustomerLocationsService } from "./customer-locations.service";

const scope = {
  organizationId: "11111111-1111-4111-8111-111111111111",
  customerId: "22222222-2222-4222-8222-222222222222",
};

function location(overrides: Partial<CustomerLocation> = {}): CustomerLocation {
  return {
    id: "33333333-3333-4333-8333-333333333333",
    ...scope,
    name: "Main DC",
    street: "1 Dock Rd",
    city: "Atlanta",
    region: "GA",
    postalCode: "30301",
    country: "US",
    timeZone: "America/New_York",
    latitude: 33.75,
    longitude: -84.39,
    geocodeStatus: "resolved",
    geoPosition: null,
    arrivalRadiusMeters: null,
    arrivalOutline: null,
    receivingHours: null,
    dockNotes: null,
    defaultInstructions: "Check in at gate 2",
    archivedAt: null,
    createdAt: new Date("2026-11-01T00:00:00Z"),
    updatedAt: new Date("2026-11-01T00:00:00Z"),
    ...overrides,
  };
}

describe(CustomerLocationsService, () => {
  let customers: MockProxy<CustomersService>;
  let repository: MockProxy<CustomerLocationsRepository>;
  let geocoding: MockProxy<GeocodingScheduler>;
  let service: CustomerLocationsService;

  beforeEach(() => {
    customers = mock<CustomersService>();
    customers.get.mockResolvedValue(mock<Customer>());
    repository = mock<CustomerLocationsRepository>();
    geocoding = mock<GeocodingScheduler>();

    service = new CustomerLocationsService(
      customers,
      repository,
      new CustomerLocationPolicy(),
      geocoding,
      mock<GeofenceShapesService>()
    );
  });

  describe("picking locations for stops", () => {
    it("rejects a newly picked location the delivery's customer does not have", async () => {
      // Another customer's or tenant's location is filtered out by the scoped lock.
      repository.findManyForShare.mockResolvedValue([]);

      await expect(
        service.lockForStops(
          scope,
          ["44444444-4444-4444-8444-444444444444"],
          new Set(["44444444-4444-4444-8444-444444444444"])
        )
      ).rejects.toBeInstanceOf(CustomerLocationNotFoundException);

      expect(repository.findManyForShare).toHaveBeenCalledWith(scope, [
        "44444444-4444-4444-8444-444444444444",
      ]);
    });

    it("rejects an archived location for a new stop", async () => {
      const archived = location({ archivedAt: new Date() });
      repository.findManyForShare.mockResolvedValue([archived]);

      await expect(
        service.lockForStops(scope, [archived.id], new Set([archived.id]))
      ).rejects.toBeInstanceOf(CustomerLocationArchivedException);
    });

    it("lets a retained stop keep its archived location", async () => {
      const archived = location({ archivedAt: new Date() });
      repository.findManyForShare.mockResolvedValue([archived]);

      await expect(
        service.lockForStops(scope, [archived.id], new Set())
      ).resolves.toStrictEqual(new Map([[archived.id, archived]]));
    });
  });

  describe("editing a location", () => {
    it("geocodes the location again when its address changes", async () => {
      const previous = location();
      repository.findByIdForUpdate.mockResolvedValue(previous);

      repository.update.mockImplementation((_scope, _id, changes) =>
        Promise.resolve({
          ...previous,
          ...changes,
          arrivalArea: null,
          waitTimes: { pickup: null, dropoff: null },
          useCount: 0,
        })
      );

      await service.update(scope, previous.id, { street: "9 Other Rd" });

      expect(repository.update).toHaveBeenCalledWith(scope, previous.id, {
        street: "9 Other Rd",
        latitude: null,
        longitude: null,
        geocodeStatus: "pending",
      });

      expect(geocoding.schedule).toHaveBeenCalledWith("customer_location", [
        previous.id,
      ]);
    });

    it("keeps the coordinates when only the instructions change", async () => {
      const previous = location();
      repository.findByIdForUpdate.mockResolvedValue(previous);

      repository.update.mockImplementation((_scope, _id, changes) =>
        Promise.resolve({
          ...previous,
          ...changes,
          arrivalArea: null,
          waitTimes: { pickup: null, dropoff: null },
          useCount: 0,
        })
      );

      await service.update(scope, previous.id, {
        defaultInstructions: "Dock 7",
      });

      expect(repository.update).toHaveBeenCalledWith(scope, previous.id, {
        defaultInstructions: "Dock 7",
        latitude: 33.75,
        longitude: -84.39,
        geocodeStatus: "resolved",
      });

      expect(geocoding.schedule).not.toHaveBeenCalled();
    });

    it("treats another tenant's customer as missing before touching locations", async () => {
      customers.get.mockRejectedValue(new CustomerNotFoundException());

      await expect(
        service.update(scope, location().id, { name: "Renamed" })
      ).rejects.toBeInstanceOf(CustomerNotFoundException);

      expect(repository.findByIdForUpdate).not.toHaveBeenCalled();
    });
  });
});
