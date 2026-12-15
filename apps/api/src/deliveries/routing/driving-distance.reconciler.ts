import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

import {
  scheduleRecurringJob,
  unscheduleRecurringJob,
} from "@/core/queue/recurring-job";

import {
  DrivingDistanceQueue,
  DRIVING_DISTANCE_QUEUE,
} from "./driving-distance.queue";
import { DrivingDistanceRepository } from "./driving-distance.repository";
import { RoutingClient } from "./routing.client";

const RECONCILE_INTERVAL_MS = 10 * 60_000;

/** The reconcile job on the feature queue, run every interval by its processor. */
export const DRIVING_DISTANCE_RECONCILE_JOB = "reconcile";

const SCHEDULER_ID = "driving-distance-reconcile";
const RECONCILE_BATCH_SIZE = 50;

/**
 * Re-queues distance work that a stop write or geocoding result could not
 * queue (Redis outage, routing enabled later, seeded deliveries). Jobs are
 * idempotent, so re-queuing a delivery that is already being computed is safe.
 */
@Injectable()
export class DrivingDistanceReconciler implements OnApplicationBootstrap {
  private readonly logger = new Logger(DrivingDistanceReconciler.name);

  constructor(
    @InjectQueue(DRIVING_DISTANCE_QUEUE) private readonly bullQueue: Queue,
    private readonly distances: DrivingDistanceRepository,
    private readonly queue: DrivingDistanceQueue,
    private readonly routing: RoutingClient
  ) {}

  /**
   * Registers the recurring reconcile job (worker processes only, through
   * `workerProviders`). The queue's processor calls `reconcile`.
   */
  async onApplicationBootstrap() {
    try {
      if (!this.routing.isConfigured()) {
        // Routing is off: drop the schedule a previous start registered.
        await unscheduleRecurringJob(this.bullQueue, SCHEDULER_ID);

        return;
      }

      await scheduleRecurringJob(this.bullQueue, {
        schedulerId: SCHEDULER_ID,
        jobName: DRIVING_DISTANCE_RECONCILE_JOB,
        everyMs: RECONCILE_INTERVAL_MS,
        runAtStartup: true,
      });
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule driving-distance-reconcile",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  async reconcile() {
    try {
      const deliveryIds =
        await this.distances.findOpenDeliveriesNeedingDistance(
          RECONCILE_BATCH_SIZE
        );

      await Promise.all(
        deliveryIds.map((deliveryId) => this.queue.scheduleDelivery(deliveryId))
      );
    } catch (error) {
      this.logger.error("Driving distance reconciliation failed", error);
    }
  }
}
