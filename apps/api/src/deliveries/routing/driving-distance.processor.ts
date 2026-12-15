import { Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { Job } from "bullmq";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";

import {
  DRIVING_DISTANCE_ATTEMPTS,
  DRIVING_DISTANCE_MIN_INTERVAL_MS,
  DRIVING_DISTANCE_QUEUE,
} from "./driving-distance.queue";
import {
  DRIVING_DISTANCE_RECONCILE_JOB,
  DrivingDistanceReconciler,
} from "./driving-distance.reconciler";
import { DrivingDistanceRepository } from "./driving-distance.repository";
import { routeKey } from "./route-key";
import { RoutingUnavailableError } from "./routing-unavailable.error";
import { RoutingClient } from "./routing.client";

/**
 * Runs the routing queue's jobs one at a time within the provider's rate
 * limit, computing a delivery's driving distance once per distinct stop route. Waits
 * while stops are still being geocoded (the geocoder re-queues the delivery),
 * and stores null, never an estimate, when the route cannot be computed.
 */
@Processor(DRIVING_DISTANCE_QUEUE, {
  concurrency: 1,
  limiter: { max: 1, duration: DRIVING_DISTANCE_MIN_INTERVAL_MS },
})
@Injectable()
export class DrivingDistanceProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(DrivingDistanceProcessor.name);

  constructor(
    private readonly distances: DrivingDistanceRepository,
    private readonly routing: RoutingClient,
    private readonly reconciler: DrivingDistanceReconciler
  ) {
    super();
  }

  async process(job: Job<{ deliveryId: string }>) {
    if (job.name === DRIVING_DISTANCE_RECONCILE_JOB) {
      await this.reconciler.reconcile();

      return;
    }

    const { deliveryId } = job.data;

    const state = await this.distances.findRouteState(deliveryId);

    if (!state || state.awaitingGeocoding || !this.routing.isConfigured()) {
      return;
    }

    const key = routeKey(state.stops);

    // No placeable route (an unresolved stop, or fewer than two stops): readers show nothing.
    if (
      key === null ||
      (key === state.storedRouteKey && !state.storedRouteIncomplete)
    ) {
      return;
    }

    try {
      const route = await this.routing.drivingRoute(key);

      if (route === null) {
        this.logger.warn(`No driving route for delivery ${deliveryId}`);
      }

      await this.distances.recordIfCurrent(deliveryId, key, route);
    } catch (error) {
      const attempts = job.opts.attempts ?? DRIVING_DISTANCE_ATTEMPTS;

      if (job.attemptsMade + 1 >= attempts) {
        // Store null only for a request the service will always refuse. A
        // recoverable failure (outage, network error, quota, bad key) stays
        // unrecorded so the reconciler retries it once the service is back.
        if (error instanceof RoutingUnavailableError && !error.recoverable) {
          await this.distances.recordIfCurrent(deliveryId, key, null);
        }

        this.logger.warn(
          `Driving distance for delivery ${deliveryId} failed after ${attempts} attempts: ${error instanceof Error ? error.message : "Error"}`
        );
      }

      throw error;
    }
  }
}
