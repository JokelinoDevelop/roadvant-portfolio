import { Processor } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Job } from "bullmq";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";
import { env } from "@/env";

import { DRIVING_DISTANCE_MIN_INTERVAL_MS } from "./driving-distance.queue";
import { REMAINING_DISTANCE_QUEUE } from "./remaining-distance.queue";
import { RemainingDistanceService } from "./remaining-distance.service";

/**
 * Refreshes a delivery's route to its next stop. With a routing provider the
 * queue keeps to the provider's rate (one request per 1.6 s app-wide), so
 * the number of fresh ETAs is bounded by the provider, not by this queue;
 * without one, jobs only read the database and run unthrottled.
 */
@Processor(REMAINING_DISTANCE_QUEUE, {
  concurrency: env.ROUTING_PROVIDER ? 1 : 4,
  limiter: env.ROUTING_PROVIDER
    ? { max: 1, duration: DRIVING_DISTANCE_MIN_INTERVAL_MS }
    : undefined,
})
@Injectable()
export class RemainingDistanceProcessor extends LoggedWorkerHost {
  constructor(private readonly remainingDistance: RemainingDistanceService) {
    super();
  }

  async process(job: Job<{ deliveryId: string }>) {
    await this.remainingDistance.compute(job.data.deliveryId);
  }
}
