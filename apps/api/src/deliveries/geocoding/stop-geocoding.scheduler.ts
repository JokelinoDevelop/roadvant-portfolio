import { Injectable } from "@nestjs/common";

import { GeocodingScheduler } from "@/core/geocoding/geocoding.scheduler";

import { StopGeocodingRepository } from "./stop-geocoding.repository";

/** Queues geocoding for a delivery's pending stops, from its outbox handler. */
@Injectable()
export class StopGeocodingScheduler {
  constructor(
    private readonly geocodingRepository: StopGeocodingRepository,
    private readonly geocoding: GeocodingScheduler
  ) {}

  /**
   * Queues the delivery's pending stops. Throws when it cannot, so the outbox
   * retries; the geocoding reconciler still retries anything left pending.
   */
  async enqueueDelivery(deliveryId: string) {
    await this.geocoding.schedule(
      "stop",
      await this.geocodingRepository.findPendingStopIds(deliveryId)
    );
  }
}
