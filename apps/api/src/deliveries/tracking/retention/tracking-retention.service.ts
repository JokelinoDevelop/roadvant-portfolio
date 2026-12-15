import { Transactional } from "@nestjs-cls/transactional";
import { Injectable, Logger } from "@nestjs/common";
import { TRACKING_RETENTION_YEARS } from "@roadvant/shared/legal-documents";

import { summarizeTripMovement } from "../trip-summary/trip-movement";
import { TripSummaryRepository } from "../trip-summary/trip-summary.repository";
import { TrackingRetentionRepository } from "./tracking-retention.repository";
import type { ExpiredDelivery } from "./tracking-retention.repository";

/** Deliveries whose routes one batch purges. */
const DELIVERY_BATCH_SIZE = 50;

function toWholeMinutes(ms: number) {
  return Math.round(ms / 60_000);
}

/** The instant before which a delivery must have closed for its route to go. */
export function retentionCutoff(now: Date) {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - TRACKING_RETENTION_YEARS);

  return cutoff;
}

/**
 * Purges recorded routes `TRACKING_RETENTION_YEARS` after their delivery
 * closed. Each delivery is purged in its own transaction: its trip figures
 * are saved and its sessions (with their points) deleted, together or not at
 * all. A delivery that fails is logged and skipped, so it cannot hold up the
 * others; the next run tries it again.
 */
@Injectable()
export class TrackingRetentionService {
  private readonly logger = new Logger(TrackingRetentionService.name);

  constructor(
    private readonly retention: TrackingRetentionRepository,
    private readonly tripSummary: TripSummaryRepository
  ) {}

  /**
   * Purges one batch, leaving out deliveries in `failedIds` and adding the
   * ones that fail now. Returns how many deliveries the batch looked at.
   */
  async purgeBatch(now: Date, failedIds: Set<string>) {
    const cutoff = retentionCutoff(now);

    const expired = await this.retention.findExpired(
      cutoff,
      DELIVERY_BATCH_SIZE,
      [...failedIds]
    );

    for (const delivery of expired) {
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop -- One delivery per transaction, in order.
        await this.purgeDelivery(delivery, cutoff, now);
      } catch (error) {
        // Survived on purpose: one bad route must not stop the others.
        failedIds.add(delivery.deliveryId);

        this.logger.error(
          `Purging the route of delivery ${delivery.deliveryId} failed`,
          error instanceof Error ? error.stack : undefined
        );
      }
    }

    return expired.length;
  }

  @Transactional()
  private async purgeDelivery(
    delivery: ExpiredDelivery,
    cutoff: Date,
    removedAt: Date
  ) {
    if (!(await this.retention.lockIfExpired(delivery, cutoff))) {
      return;
    }

    await this.saveRouteSummary(delivery, removedAt);
    await this.retention.deleteSessions(delivery);
  }

  /** Keeps the trip figures the summary shows once the points are gone. */
  private async saveRouteSummary(delivery: ExpiredDelivery, removedAt: Date) {
    const samples = await this.tripSummary.listSamples(delivery);
    const movement = summarizeTripMovement(samples);

    await this.retention.saveRouteSummary({
      ...delivery,
      trackedFrom: movement.firstCapturedAt,
      trackedUntil: movement.lastCapturedAt,
      distanceMeters: Math.round(movement.distanceMeters),
      drivingMinutes: toWholeMinutes(movement.drivingMs),
      stoppedMinutes: toWholeMinutes(movement.stoppedMs),
      untrackedMinutes: toWholeMinutes(movement.untrackedMs),
      stopPeriodCount: movement.stopPeriodCount,
      sampleCount: samples.length,
      discardedSampleCount: movement.discardedSampleCount,
      routeHistoryRemovedAt: removedAt,
    });
  }
}
