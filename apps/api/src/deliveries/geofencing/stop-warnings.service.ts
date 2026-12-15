import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";
import { isArrivalTapFar } from "@/geofences/arrival-tap";
import { GEOFENCE_THRESHOLDS } from "@/geofences/geofence.thresholds";

import { StopNotFoundException } from "../stops/stops.exceptions";
import { StopWarningsRepository } from "./stop-warnings.repository";

/**
 * Geofence warnings for Needs attention (Part C). They flag, never block:
 * the milestone is recorded either way. Both clear when the broker dismisses
 * them; an arrival far from the stop also clears when the broker records or
 * corrects the arrival, and an out-of-order visit once the stop is arrived.
 */
@Injectable()
export class StopWarningsService {
  constructor(
    private readonly warnings: StopWarningsRepository,
    private readonly outbox: OutboxWriter
  ) {}

  /**
   * Call inside the transaction of a driver's arrival tap. Compares the tap
   * with the truck's position from the last few minutes.
   */
  async checkArrivalTap(
    delivery: { id: string; organizationId: string; loadNumber: string },
    stop: { id: string; locationName: string | null; position: number },
    tappedAt: Date,
    actorId: string
  ) {
    const measured = await this.warnings.findLatestDistance(
      delivery.id,
      stop.id,
      new Date(
        tappedAt.getTime() - GEOFENCE_THRESHOLDS.arrivalTapPositionMaxAgeMs
      )
    );

    if (
      !(
        measured &&
        isArrivalTapFar(measured.distanceMeters, measured.radiusMeters)
      )
    ) {
      return;
    }

    await this.warnings.flagArrivalFar(stop.id, tappedAt);

    // Notifications decide who is told, after commit.
    await this.outbox.add(OUTBOX_TOPICS.arrivalFarFromStop, delivery.id, {
      version: 1,
      deliveryId: delivery.id,
      stopId: stop.id,
      actorId,
    });
  }

  /** The broker recorded or corrected the arrival: their entry settles the warning. */
  clearArrivalFar(stopId: string) {
    return this.warnings.clearArrivalFar(stopId);
  }

  /** A visit was confirmed at a stop that was not next. Once per stop. */
  flagVisitedOutOfOrder(stopId: string, at: Date) {
    return this.warnings.flagVisitedOutOfOrder(stopId, at);
  }

  @Transactional()
  async dismiss(organizationId: string, deliveryId: string, stopId: string) {
    if (!(await this.warnings.dismiss(organizationId, deliveryId, stopId))) {
      throw new StopNotFoundException();
    }
  }
}
