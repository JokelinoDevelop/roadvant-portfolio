import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import type { CustomerLocation } from "@/core/database/schemas";
import type { GeocodeState } from "@/core/geocoding/geocodable-address";
import {
  GeocodeStatus,
  geocodeStateAfterEdit,
  geocodeStateForNewAddress,
} from "@/core/geocoding/geocodable-address";
import { GeocodingScheduler } from "@/core/geocoding/geocoding.scheduler";
import { GeofenceShapesService } from "@/geofences/geofence-shapes.service";

import { CustomerLocationNotFoundException } from "../customer.exceptions";
import { CustomersService } from "../customers.service";
import { CustomerLocationPolicy } from "../policies/customer-location.policy";
import { CustomerLocationsRepository } from "./customer-locations.repository";
import type {
  CreateCustomerLocationInput,
  UpdateCustomerLocationInput,
} from "./dto/customer-location.dto";

type LocationScope = { organizationId: string; customerId: string };

/**
 * A customer's facilities. Every operation first resolves the customer within
 * the active organization, so another tenant's customer looks missing.
 * Archived customers stay editable, and so do their locations. A new or
 * re-addressed location is geocoded like a stop, after the write commits.
 */
@Injectable()
export class CustomerLocationsService {
  constructor(
    private readonly customers: CustomersService,
    private readonly locations: CustomerLocationsRepository,
    private readonly policy: CustomerLocationPolicy,
    private readonly geocoding: GeocodingScheduler,
    private readonly geofenceShapes: GeofenceShapesService
  ) {}

  async list(scope: LocationScope, includeArchived: boolean) {
    await this.customers.get(scope.organizationId, scope.customerId);

    return { data: await this.locations.list(scope, includeArchived) };
  }

  async create(scope: LocationScope, input: CreateCustomerLocationInput) {
    await this.customers.get(scope.organizationId, scope.customerId);
    // Not geocoded yet: the outline is placed against the address on a later save.
    await this.geofenceShapes.assertSavable(input.arrivalArea ?? null, null);

    const location = await this.locations.create(
      scope,
      input,
      geocodeStateForNewAddress({
        street: input.street,
        city: input.city,
        region: input.region ?? null,
        postalCode: input.postalCode ?? null,
        country: input.country,
      })
    );

    await this.scheduleGeocoding(location);

    return location;
  }

  async update(
    scope: LocationScope,
    locationId: string,
    input: UpdateCustomerLocationInput
  ) {
    const location = await this.applyUpdate(scope, locationId, input);

    await this.scheduleGeocoding(location);

    return location;
  }

  archive(scope: LocationScope, locationId: string) {
    return this.setArchivedAt(scope, locationId, new Date());
  }

  /** The worker skips archived locations, so one still pending is queued again. */
  async unarchive(scope: LocationScope, locationId: string) {
    const location = await this.setArchivedAt(scope, locationId, null);

    await this.scheduleGeocoding(location);

    return location;
  }

  /**
   * Locks the locations a stop plan references, within the delivery's
   * customer, and checks the ones being newly picked: another customer's or
   * tenant's is a 404 and an archived one a 409. References a plan merely
   * keeps are not checked again. Call inside the stop write transaction.
   * @returns every referenced location of the customer, by id.
   */
  async lockForStops(
    scope: LocationScope,
    referencedIds: readonly string[],
    newlyPickedIds: ReadonlySet<string>
  ): Promise<Map<string, CustomerLocation>> {
    const locations = await this.locations.findManyForShare(scope, [
      ...new Set(referencedIds),
    ]);

    const byId = new Map(locations.map((location) => [location.id, location]));

    for (const id of newlyPickedIds) {
      const location = byId.get(id);

      if (!location) {
        throw new CustomerLocationNotFoundException();
      }

      this.policy.assertPickableForStop(location);
    }

    return byId;
  }

  /**
   * Recomputes a facility's wait times after a stay there ended. Called by
   * the geofence engine inside its transaction when a visit closes.
   */
  refreshWaitTimes(locationId: string) {
    return this.locations.refreshWaitTimes(locationId);
  }

  /** Reads the previous address under a row lock, so the geocoding state follows the latest one. */
  @Transactional()
  private async applyUpdate(
    scope: LocationScope,
    locationId: string,
    input: UpdateCustomerLocationInput
  ) {
    await this.customers.get(scope.organizationId, scope.customerId);

    const previous = await this.locations.findByIdForUpdate(scope, locationId);

    if (!previous) {
      throw new CustomerLocationNotFoundException();
    }

    const nextAddress = {
      street: input.street ?? previous.street,
      city: input.city ?? previous.city,
      region: input.region === undefined ? previous.region : input.region,
      postalCode:
        input.postalCode === undefined ? previous.postalCode : input.postalCode,
      country: input.country ?? previous.country,
    };

    const geocodeState = geocodeStateAfterEdit(previous, nextAddress);

    if (input.arrivalArea !== undefined) {
      await this.geofenceShapes.assertSavable(
        input.arrivalArea,
        knownPosition(geocodeState)
      );
    }

    const location = await this.locations.update(scope, locationId, {
      ...input,
      ...geocodeState,
    });

    if (!location) {
      throw new CustomerLocationNotFoundException();
    }

    return location;
  }

  private async setArchivedAt(
    scope: LocationScope,
    locationId: string,
    archivedAt: Date | null
  ) {
    await this.customers.get(scope.organizationId, scope.customerId);

    const location = await this.locations.update(scope, locationId, {
      archivedAt,
    });

    if (!location) {
      throw new CustomerLocationNotFoundException();
    }

    return location;
  }

  private async scheduleGeocoding(
    location: Pick<CustomerLocation, "id" | "geocodeStatus">
  ) {
    if (location.geocodeStatus === GeocodeStatus.Pending) {
      await this.geocoding.schedule("customer_location", [location.id]);
    }
  }
}

function knownPosition(state: GeocodeState) {
  return state.latitude === null || state.longitude === null
    ? null
    : { latitude: state.latitude, longitude: state.longitude };
}
