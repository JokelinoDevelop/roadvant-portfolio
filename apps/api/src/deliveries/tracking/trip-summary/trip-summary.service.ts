import { Injectable } from "@nestjs/common";

import { DeliveryStatus } from "../../delivery.enums";
import { DeliveriesReadRepository } from "../../delivery/deliveries-read.repository";
import { DeliveryNotFoundException } from "../../delivery/delivery.exceptions";
import type { TripSummaryResponseInput } from "./dto/trip-summary.dto";
import { arrivalTiming, dwellMinutes } from "./stop-visits";
import { summarizeTripMovement } from "./trip-movement";
import { TripSummaryRepository } from "./trip-summary.repository";

function toWholeMinutes(ms: number) {
  return Math.round(ms / 60_000);
}

/**
 * Trip statistics for the broker's route replay: distance and driving/stopped
 * time from recorded samples, and per-stop dwell and punctuality from the
 * driver's arrival/departure taps. Once the route is purged after the
 * retention period, the movement figures come from the summary saved then. Callers have proven `delivery:read` in the
 * active organization; the delivery lookup is constrained to it, so another
 * organization's delivery is indistinguishable from a missing one.
 */
@Injectable()
export class TripSummaryService {
  constructor(
    private readonly deliveriesReadRepository: DeliveriesReadRepository,
    private readonly tripSummaryRepository: TripSummaryRepository
  ) {}

  async getSummary(
    organizationId: string,
    deliveryId: string
  ): Promise<TripSummaryResponseInput> {
    const delivery = await this.deliveriesReadRepository.findById(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    const scope = { organizationId, deliveryId };

    const [storedMovement, stopVisits] = await Promise.all([
      this.tripSummaryRepository.findRouteSummary(scope),
      this.tripSummaryRepository.listStopVisits(deliveryId),
    ]);

    const movement = storedMovement ?? (await this.computeMovement(scope));

    return {
      inProgress: delivery.status === DeliveryStatus.Active,
      ...movement,
      stops: stopVisits.map((stop) => ({
        stopId: stop.stopId,
        arrivedAt: stop.arrivedAt,
        departedAt: stop.departedAt,
        dwellMinutes: dwellMinutes(stop),
        arrivalTiming: arrivalTiming(stop),
      })),
    };
  }

  /** Trip figures from the recorded samples, while the route is still kept. */
  private async computeMovement(scope: {
    organizationId: string;
    deliveryId: string;
  }) {
    const samples = await this.tripSummaryRepository.listSamples(scope);
    const movement = summarizeTripMovement(samples);

    return {
      trackedFrom: movement.firstCapturedAt,
      trackedUntil: movement.lastCapturedAt,
      distanceMeters: Math.round(movement.distanceMeters),
      drivingMinutes: toWholeMinutes(movement.drivingMs),
      stoppedMinutes: toWholeMinutes(movement.stoppedMs),
      untrackedMinutes: toWholeMinutes(movement.untrackedMs),
      stopPeriodCount: movement.stopPeriodCount,
      sampleCount: samples.length,
      discardedSampleCount: movement.discardedSampleCount,
      routeHistoryRemovedAt: null,
    };
  }
}
