import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

import { scheduleRecurringJob } from "@/core/queue/recurring-job";

import {
  ApproachEmailQueue,
  APPROACH_EMAIL_QUEUE,
} from "./approach-email.queue";

const RECONCILE_INTERVAL_MS = 30_000;

/** The reconcile job on the feature queue, run every interval by its processor. */
export const APPROACH_EMAIL_RECONCILE_JOB = "reconcile";

const SCHEDULER_ID = "approach-email-reconcile";

/** Queues approach emails left pending (a lost job, a retry after a failed attempt). */
@Injectable()
export class ApproachEmailReconciler implements OnApplicationBootstrap {
  private readonly logger = new Logger(ApproachEmailReconciler.name);

  constructor(
    @InjectQueue(APPROACH_EMAIL_QUEUE) private readonly bullQueue: Queue,
    private readonly queue: ApproachEmailQueue
  ) {}

  /**
   * Registers the recurring reconcile job (worker processes only, through
   * `workerProviders`). The queue's processor calls `runOnce`.
   */
  async onApplicationBootstrap() {
    try {
      await scheduleRecurringJob(this.bullQueue, {
        schedulerId: SCHEDULER_ID,
        jobName: APPROACH_EMAIL_RECONCILE_JOB,
        everyMs: RECONCILE_INTERVAL_MS,
        runAtStartup: false,
      });
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule approach-email-reconcile",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  async runOnce() {
    try {
      await this.queue.enqueuePending();
    } catch (error) {
      this.logger.error(
        "Approach email reconciliation failed",
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
