import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

import { scheduleRecurringJob } from "@/core/queue/recurring-job";

import { PushQueue, PUSH_QUEUE } from "./push.queue";
import { PushRepository } from "./push.repository";

const RECONCILE_INTERVAL_MS = 60_000;

/** The reconcile job on the feature queue, run every interval by its processor. */
export const PUSH_RECONCILE_JOB = "reconcile";

const SCHEDULER_ID = "push-reconcile";

const RECONCILE_BATCH_SIZE = 200;

/** Re-queues pushes still pending, such as those whose enqueue failed. */
@Injectable()
export class PushReconciler implements OnApplicationBootstrap {
  private readonly logger = new Logger(PushReconciler.name);

  constructor(
    @InjectQueue(PUSH_QUEUE) private readonly bullQueue: Queue,
    private readonly pushes: PushRepository,
    private readonly queue: PushQueue
  ) {}

  /**
   * Registers the recurring reconcile job (worker processes only, through
   * `workerProviders`). The queue's processor calls `runOnce`.
   */
  async onApplicationBootstrap() {
    try {
      await scheduleRecurringJob(this.bullQueue, {
        schedulerId: SCHEDULER_ID,
        jobName: PUSH_RECONCILE_JOB,
        everyMs: RECONCILE_INTERVAL_MS,
        runAtStartup: true,
      });
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule push-reconcile",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  async runOnce() {
    try {
      const pushIds = await this.pushes.findPendingIds(RECONCILE_BATCH_SIZE);

      const results = await Promise.allSettled(
        pushIds.map((pushId) => this.queue.enqueue(pushId))
      );

      for (const [index, result] of results.entries()) {
        if (result.status === "rejected") {
          this.logger.warn(`Could not enqueue push ${pushIds[index]}`);
        }
      }
    } catch (error) {
      this.logger.error(
        "Push reconciliation failed",
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
