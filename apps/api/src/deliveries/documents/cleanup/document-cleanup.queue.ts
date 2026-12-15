import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

export const DOCUMENT_CLEANUP_QUEUE = "delivery-document-cleanup";

const DOCUMENT_CLEANUP_JOB = "purge-delivery-documents";

const SCHEDULER_ID = "delivery-document-cleanup-hourly";

const CLEANUP_INTERVAL_MS = 60 * 60_000;

/**
 * Registers the hourly cleanup with BullMQ's job scheduler. Upserting is
 * idempotent, so every API instance can do it at startup and Redis still runs
 * one job per interval.
 */
@Injectable()
export class DocumentCleanupQueue implements OnApplicationBootstrap {
  private readonly logger = new Logger(DocumentCleanupQueue.name);

  constructor(
    @InjectQueue(DOCUMENT_CLEANUP_QUEUE) private readonly bullQueue: Queue
  ) {}

  async onApplicationBootstrap() {
    try {
      await this.bullQueue.upsertJobScheduler(
        SCHEDULER_ID,
        { every: CLEANUP_INTERVAL_MS },
        {
          name: DOCUMENT_CLEANUP_JOB,
          opts: { removeOnComplete: true, removeOnFail: 100 },
        }
      );
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule delivery document cleanup",
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
