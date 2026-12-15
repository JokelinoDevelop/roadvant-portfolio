import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";

import { FAILED_JOB_RETENTION } from "@/core/queue/failed-job-retention";

export const TRACKING_WAKE_QUEUE = "tracking-wake";

export const TRACKING_WAKE_JOB = "wake";

/**
 * Silent wake-up pushes for quiet tracking sessions (`deliveries/tracking/wake`
 * decides which). A wake is best effort and never retried: the next scan, or
 * the check-in that follows a lost location, covers a failed one.
 */
@Injectable()
export class TrackingWakeQueue {
  constructor(
    @InjectQueue(TRACKING_WAKE_QUEUE) private readonly bullQueue: Queue
  ) {}

  async enqueue(sessionId: string, driverId: string) {
    await this.bullQueue.add(
      TRACKING_WAKE_JOB,
      { sessionId, driverId },
      {
        attempts: 1,
        removeOnComplete: true,
        removeOnFail: FAILED_JOB_RETENTION,
      }
    );
  }
}
