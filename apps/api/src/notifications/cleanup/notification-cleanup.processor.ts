import { Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";

import { NotificationsRepository } from "../notifications.repository";
import { NOTIFICATION_CLEANUP_QUEUE } from "./notification-cleanup.queue";

/** Notifications older than this are deleted. */
export const NOTIFICATION_RETENTION_MS = 90 * 24 * 60 * 60_000;

const CLEANUP_BATCH_SIZE = 1000;

/** Deletes notifications past retention, batch by batch until none are left. */
@Processor(NOTIFICATION_CLEANUP_QUEUE, { concurrency: 1 })
@Injectable()
export class NotificationCleanupProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(NotificationCleanupProcessor.name);

  constructor(private readonly notifications: NotificationsRepository) {
    super();
  }

  async process() {
    const before = new Date(Date.now() - NOTIFICATION_RETENTION_MS);
    const total = await this.purgeAll(before);

    if (total > 0) {
      this.logger.log(`Deleted ${total} notifications past retention`);
    }
  }

  /** One batch per statement, so no single delete holds locks for long. */
  private async purgeAll(before: Date, deletedSoFar = 0): Promise<number> {
    const deleted = await this.notifications.deleteCreatedBefore(
      before,
      CLEANUP_BATCH_SIZE
    );

    return deleted === 0
      ? deletedSoFar
      : this.purgeAll(before, deletedSoFar + deleted);
  }
}
