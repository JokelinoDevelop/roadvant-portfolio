import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

export const NOTIFICATION_CLEANUP_QUEUE = "notification-cleanup";

const NOTIFICATION_CLEANUP_JOB = "purge-notifications";

const SCHEDULER_ID = "notification-cleanup-hourly";

const CLEANUP_INTERVAL_MS = 60 * 60_000;

/**
 * Registers the hourly retention cleanup with BullMQ's job scheduler.
 * Upserting is idempotent, so every API instance can do it at startup and
 * Redis still runs one job per interval.
 */
@Injectable()
export class NotificationCleanupQueue implements OnApplicationBootstrap {
  private readonly logger = new Logger(NotificationCleanupQueue.name);

  constructor(
    @InjectQueue(NOTIFICATION_CLEANUP_QUEUE) private readonly bullQueue: Queue
  ) {}

  async onApplicationBootstrap() {
    try {
      await this.bullQueue.upsertJobScheduler(
        SCHEDULER_ID,
        { every: CLEANUP_INTERVAL_MS },
        {
          name: NOTIFICATION_CLEANUP_JOB,
          opts: { removeOnComplete: true, removeOnFail: 100 },
        }
      );
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule notification cleanup",
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
