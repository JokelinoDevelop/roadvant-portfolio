import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

export const ABANDONED_UPLOADS_QUEUE = "proof-abandoned-uploads";

const ABANDONED_UPLOADS_JOB = "delete-abandoned-uploads";

const SCHEDULER_ID = "proof-abandoned-uploads-hourly";

const CLEANUP_INTERVAL_MS = 60 * 60_000;

/**
 * Registers the hourly cleanup with BullMQ's job scheduler. Upserting is
 * idempotent, so every API instance can do it at startup and Redis still runs
 * one job per interval.
 */
@Injectable()
export class AbandonedUploadsQueue implements OnApplicationBootstrap {
  private readonly logger = new Logger(AbandonedUploadsQueue.name);

  constructor(
    @InjectQueue(ABANDONED_UPLOADS_QUEUE) private readonly bullQueue: Queue
  ) {}

  async onApplicationBootstrap() {
    try {
      await this.bullQueue.upsertJobScheduler(
        SCHEDULER_ID,
        { every: CLEANUP_INTERVAL_MS },
        {
          name: ABANDONED_UPLOADS_JOB,
          opts: { removeOnComplete: true, removeOnFail: 100 },
        }
      );
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule abandoned proof upload cleanup",
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
