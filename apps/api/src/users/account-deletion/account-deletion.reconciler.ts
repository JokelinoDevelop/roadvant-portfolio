import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

import { scheduleRecurringJob } from "@/core/queue/recurring-job";

import {
  AccountDeletionQueue,
  ACCOUNT_DELETION_QUEUE,
} from "./account-deletion.queue";
import { AccountDeletionRepository } from "./account-deletion.repository";

const RECONCILE_INTERVAL_MS = 5 * 60_000;

/** The reconcile job on the feature queue, run every interval by its processor. */
export const ACCOUNT_DELETION_RECONCILE_JOB = "reconcile";

const SCHEDULER_ID = "account-deletion-reconcile";

const RECONCILE_BATCH_SIZE = 100;

/**
 * Finishes interrupted deletions: requeues every account marked for deletion
 * but not yet erased (a lost job, Redis down when it was queued, a crash
 * mid-erasure). Erasure is idempotent, so a duplicate does no harm.
 */
@Injectable()
export class AccountDeletionReconciler implements OnApplicationBootstrap {
  private readonly logger = new Logger(AccountDeletionReconciler.name);

  constructor(
    @InjectQueue(ACCOUNT_DELETION_QUEUE) private readonly bullQueue: Queue,
    private readonly accounts: AccountDeletionRepository,
    private readonly queue: AccountDeletionQueue
  ) {}

  /**
   * Registers the recurring reconcile job (worker processes only, through
   * `workerProviders`). The queue's processor calls `runOnce`.
   */
  async onApplicationBootstrap() {
    try {
      await scheduleRecurringJob(this.bullQueue, {
        schedulerId: SCHEDULER_ID,
        jobName: ACCOUNT_DELETION_RECONCILE_JOB,
        everyMs: RECONCILE_INTERVAL_MS,
        runAtStartup: true,
      });
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule account-deletion-reconcile",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  async runOnce() {
    try {
      const userIds =
        await this.accounts.findUnfinishedDeletionIds(RECONCILE_BATCH_SIZE);

      const results = await Promise.allSettled(
        userIds.map((userId) => this.queue.enqueueErasure(userId))
      );

      for (const [index, outcome] of results.entries()) {
        if (outcome.status === "rejected") {
          this.logger.warn(`Could not requeue erasure of ${userIds[index]}`);
        }
      }
    } catch (error) {
      this.logger.error(
        "Account deletion reconciliation failed",
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
