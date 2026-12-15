import { Injectable } from "@nestjs/common";

import type {
  GeocodableAddress,
  GeocodedCoordinates,
} from "@/core/geocoding/geocodable-address";
import type { GeocodingTargetService } from "@/core/geocoding/geocoding-target";

import { CustomerLocationGeocodingRepository } from "./customer-location-geocoding.repository";

/** Customer locations as a geocoding target, processed by the geocoding worker. */
@Injectable()
export class CustomerLocationGeocodingService implements GeocodingTargetService {
  constructor(
    private readonly repository: CustomerLocationGeocodingRepository
  ) {}

  findPendingAddress(locationId: string) {
    return this.repository.findPendingAddress(locationId);
  }

  findOldestPendingIds(limit: number) {
    return this.repository.findOldestPendingIds(limit);
  }

  recordLookup(
    locationId: string,
    address: GeocodableAddress,
    coordinates: GeocodedCoordinates | null
  ) {
    return this.repository.recordLookup(locationId, address, coordinates);
  }

  markFailed(locationId: string, address: GeocodableAddress) {
    return this.repository.markFailed(locationId, address);
  }
}
