import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { JobsOptions, Queue } from "bullmq";

import { etaRefreshIntervalMs } from "./eta-refresh-interval";
import { RemainingDistanceRepository } from "./remaining-distance.repository";

export const REMAINING_DISTANCE_QUEUE = "remaining-distance";

export const REMAINING_DISTANCE_JOB = "remaining";

/**
 * Queues the refresh of what a delivery's open tracking session says about
 * its next stop (route and unmarked visit; see `RemainingDistanceService`).
 * Queued only for a delivery with an open session, but even without a
 * routing provider, as the visit check needs none.
 * Its own queue: most jobs only read the database (the visit check, or no
 * provider), so they must not wait behind the provider's rate limit, which
 * the processor applies only when a provider is configured. Each job reads
 * the latest point and next stop when it runs.
 */
@Injectable()
export class RemainingDistanceQueue {
  private readonly logger = new Logger(RemainingDistanceQueue.name);

  constructor(
    @InjectQueue(REMAINING_DISTANCE_QUEUE) private readonly bullQueue: Queue,
    private readonly repository: RemainingDistanceRepository
  ) {}

  /**
   * Call after new tracking points have committed; never throws. Throttled
   * per delivery: the first upload in each window queues a job and later ones
   * are dropped. The window grows with the distance to the stop
   * (`etaRefreshIntervalMs`).
   */
  scheduleAfterUpload(deliveryId: string) {
    return this.schedule(deliveryId, (remainingDurationSeconds) => ({
      id: `remaining-distance:${deliveryId}`,
      ttl: etaRefreshIntervalMs(remainingDurationSeconds),
    }));
  }

  /**
   * Call after the next stop or its location may have changed (an arrival or
   * departure, a stop-plan edit, a geocoding result) has committed; never
   * throws. Not deduplicated: a throttle window would drop a departure tapped
   * soon after the arrival, or a change committed while an earlier job is
   * already routing to the old stop, leaving the next stop without an ETA.
   * These changes are few, and the processor's rate limit still protects the
   * provider.
   */
  scheduleAfterNextStopChange(deliveryId: string) {
    return this.schedule(deliveryId);
  }

  /** As `scheduleAfterNextStopChange`, but throws when it cannot queue (the outbox retries). */
  enqueueAfterNextStopChange(deliveryId: string) {
    return this.enqueue(deliveryId);
  }

  private async enqueue(
    deliveryId: string,
    throttle?: (
      remainingDurationSeconds: number | null
    ) => JobsOptions["deduplication"]
  ) {
    const session = await this.repository.findOpenSessionEta(deliveryId);

    // Most stop edits and geocoding results belong to deliveries nobody is
    // tracking; their jobs would only hold up the rate-limited queue.
    if (!session) {
      return;
    }

    const deduplication = throttle?.(session.remainingDurationSeconds);

    await this.bullQueue.add(
      REMAINING_DISTANCE_JOB,
      { deliveryId },
      {
        // A failed attempt keeps the previous value; the next trigger tries
        // again.
        attempts: 1,
        deduplication,
        removeOnComplete: true,
        removeOnFail: true,
      }
    );
  }

  private async schedule(
    deliveryId: string,
    throttle?: (
      remainingDurationSeconds: number | null
    ) => JobsOptions["deduplication"]
  ) {
    try {
      await this.enqueue(deliveryId, throttle);
    } catch (error) {
      this.logger.warn(
        `Could not schedule remaining distance for delivery ${deliveryId}`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
