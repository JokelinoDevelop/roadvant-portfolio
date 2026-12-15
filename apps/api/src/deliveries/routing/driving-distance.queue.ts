import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { Queue } from "bullmq";

import { FAILED_JOB_RETENTION } from "@/core/queue/failed-job-retention";

import { RoutingClient } from "./routing.client";

export const DRIVING_DISTANCE_QUEUE = "driving-distance";

export const DRIVING_DISTANCE_JOB = "compute";

export const DRIVING_DISTANCE_ATTEMPTS = 3;

/**
 * App-wide spacing between routing requests: OpenRouteService's free tier
 * allows 40 directions requests a minute and the public OSRM demo one a second.
 */
export const DRIVING_DISTANCE_MIN_INTERVAL_MS = 1600;

const DRIVING_DISTANCE_BACKOFF_MS = 60_000;

/**
 * Queues a distance computation for a delivery's current stops. Jobs are
 * idempotent (they skip a route already computed), so they are not
 * deduplicated: a later edit must never be dropped behind an in-flight job.
 */
@Injectable()
export class DrivingDistanceQueue {
  private readonly logger = new Logger(DrivingDistanceQueue.name);

  constructor(
    @InjectQueue(DRIVING_DISTANCE_QUEUE) private readonly bullQueue: Queue,
    private readonly routing: RoutingClient
  ) {}

  /** Queues the delivery's distance; throws when it cannot (the outbox retries). */
  async enqueueDelivery(deliveryId: string) {
    if (!this.routing.isConfigured()) {
      return;
    }

    await this.bullQueue.add(
      DRIVING_DISTANCE_JOB,
      { deliveryId },
      {
        attempts: DRIVING_DISTANCE_ATTEMPTS,
        backoff: { type: "exponential", delay: DRIVING_DISTANCE_BACKOFF_MS },
        removeOnComplete: true,
        // No jobId, so a retained failure blocks nothing.
        removeOnFail: FAILED_JOB_RETENTION,
      }
    );
  }

  /** Call after the stop change or geocoding result has committed; never throws. */
  async scheduleDelivery(deliveryId: string) {
    try {
      await this.enqueueDelivery(deliveryId);
    } catch (error) {
      this.logger.warn(
        `Could not schedule driving distance for delivery ${deliveryId}`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
