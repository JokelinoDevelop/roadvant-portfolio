import { Injectable } from "@nestjs/common";

import type {
  GeocodableAddress,
  GeocodedCoordinates,
} from "@/core/geocoding/geocodable-address";
import type { GeocodingTargetService } from "@/core/geocoding/geocoding-target";

import { RosterDriverHomeGeocodingRepository } from "./roster-driver-home-geocoding.repository";

/** Roster drivers' home bases as a geocoding target, processed by the geocoding worker. */
@Injectable()
export class RosterDriverHomeGeocodingService implements GeocodingTargetService {
  constructor(
    private readonly repository: RosterDriverHomeGeocodingRepository
  ) {}

  findPendingAddress(rosterDriverId: string) {
    return this.repository.findPendingAddress(rosterDriverId);
  }

  findOldestPendingIds(limit: number) {
    return this.repository.findOldestPendingIds(limit);
  }

  recordLookup(
    rosterDriverId: string,
    address: GeocodableAddress,
    coordinates: GeocodedCoordinates | null
  ) {
    return this.repository.recordLookup(rosterDriverId, address, coordinates);
  }

  markFailed(rosterDriverId: string, address: GeocodableAddress) {
    return this.repository.markFailed(rosterDriverId, address);
  }
}
