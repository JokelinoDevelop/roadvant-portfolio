import { Injectable } from "@nestjs/common";

import type {
  GeocodableAddress,
  GeocodedCoordinates,
} from "@/core/geocoding/geocodable-address";
import type { GeocodingTargetService } from "@/core/geocoding/geocoding-target";

import { GeofenceEvaluationQueue } from "../geofencing/geofence-evaluation.queue";
import { DrivingDistanceQueue } from "../routing/driving-distance.queue";
import { RemainingDistanceQueue } from "../routing/remaining-distance.queue";
import { StopGeocodingRepository } from "./stop-geocoding.repository";

/**
 * Stops as a geocoding target. A stop's new coordinates can complete its
 * delivery's route and change where the driver is routed next, so both
 * distance jobs follow a recorded outcome.
 */
@Injectable()
export class StopGeocodingService implements GeocodingTargetService {
  constructor(
    private readonly geocodingRepository: StopGeocodingRepository,
    private readonly drivingDistance: DrivingDistanceQueue,
    private readonly remainingDistance: RemainingDistanceQueue,
    private readonly geofenceEvaluation: GeofenceEvaluationQueue
  ) {}

  findPendingAddress(stopId: string) {
    return this.geocodingRepository.findPendingAddress(stopId);
  }

  findOldestPendingIds(limit: number) {
    return this.geocodingRepository.findOldestPendingStopIds(limit);
  }

  async recordLookup(
    stopId: string,
    address: GeocodableAddress,
    coordinates: GeocodedCoordinates | null
  ) {
    const deliveryId = await this.geocodingRepository.recordLookup(
      stopId,
      address,
      coordinates
    );

    if (!deliveryId) {
      return;
    }

    // The route may now be complete; the distance job waits while any stop is pending.
    await this.drivingDistance.scheduleDelivery(deliveryId);
    // The stop now has a location, perhaps a new one, to route the driver to.
    await this.remainingDistance.scheduleAfterNextStopChange(deliveryId);
    // A newly placed stop may have been visited already.
    await this.geofenceEvaluation.scheduleAfterStopChange(deliveryId);
  }

  async markFailed(stopId: string, address: GeocodableAddress) {
    const deliveryId = await this.geocodingRepository.markFailed(
      stopId,
      address
    );

    if (deliveryId) {
      await this.drivingDistance.scheduleDelivery(deliveryId);
    }
  }
}
