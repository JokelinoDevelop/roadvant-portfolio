import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

import { scheduleRecurringJob } from "@/core/queue/recurring-job";

import {
  NotificationEmailQueue,
  NOTIFICATION_EMAIL_QUEUE,
} from "./notification-email.queue";
import { NotificationEmailRepository } from "./notification-email.repository";

/** Pending emails are picked up within this long of their notification committing. */
const RECONCILE_INTERVAL_MS = 30_000;

/** The reconcile job on the feature queue, run every interval by its processor. */
export const NOTIFICATION_EMAIL_RECONCILE_JOB = "reconcile";

const SCHEDULER_ID = "notification-email-reconcile";

const RECONCILE_BATCH_SIZE = 200;

/**
 * Queues pending notification emails. Notifications are written inside many
 * different changes, so rather than every one queueing its own email after
 * commit, this picks up committed rows every half minute; email does not
 * need to be faster.
 */
@Injectable()
export class NotificationEmailReconciler implements OnApplicationBootstrap {
  private readonly logger = new Logger(NotificationEmailReconciler.name);

  constructor(
    @InjectQueue(NOTIFICATION_EMAIL_QUEUE) private readonly bullQueue: Queue,
    private readonly emails: NotificationEmailRepository,
    private readonly queue: NotificationEmailQueue
  ) {}

  /**
   * Registers the recurring reconcile job (worker processes only, through
   * `workerProviders`). The queue's processor calls `runOnce`.
   */
  async onApplicationBootstrap() {
    try {
      await scheduleRecurringJob(this.bullQueue, {
        schedulerId: SCHEDULER_ID,
        jobName: NOTIFICATION_EMAIL_RECONCILE_JOB,
        everyMs: RECONCILE_INTERVAL_MS,
        runAtStartup: true,
      });
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule notification-email-reconcile",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  async runOnce() {
    try {
      const emailIds = await this.emails.findPendingIds(RECONCILE_BATCH_SIZE);

      const results = await Promise.allSettled(
        emailIds.map((emailId) => this.queue.enqueue(emailId))
      );

      for (const [index, result] of results.entries()) {
        if (result.status === "rejected") {
          this.logger.warn(
            `Could not enqueue notification email ${emailIds[index]}`
          );
        }
      }
    } catch (error) {
      this.logger.error(
        "Notification email reconciliation failed",
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
