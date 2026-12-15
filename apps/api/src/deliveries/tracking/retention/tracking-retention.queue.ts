import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

export const TRACKING_RETENTION_QUEUE = "tracking-retention";

const TRACKING_RETENTION_JOB = "purge-expired-routes";

const SCHEDULER_ID = "tracking-retention-daily";

const RETENTION_INTERVAL_MS = 24 * 60 * 60_000;

/**
 * Registers the daily route retention purge with BullMQ's job scheduler.
 * Upserting is idempotent, so every API instance can do it at startup and
 * Redis still runs one job per interval.
 */
@Injectable()
export class TrackingRetentionQueue implements OnApplicationBootstrap {
  private readonly logger = new Logger(TrackingRetentionQueue.name);

  constructor(
    @InjectQueue(TRACKING_RETENTION_QUEUE) private readonly bullQueue: Queue
  ) {}

  async onApplicationBootstrap() {
    try {
      await this.bullQueue.upsertJobScheduler(
        SCHEDULER_ID,
        { every: RETENTION_INTERVAL_MS },
        {
          name: TRACKING_RETENTION_JOB,
          opts: { removeOnComplete: true, removeOnFail: 100 },
        }
      );
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule tracking retention",
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
