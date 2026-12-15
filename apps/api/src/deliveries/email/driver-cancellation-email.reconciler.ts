import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { z } from "zod";

import { scheduleRecurringJob } from "@/core/queue/recurring-job";

import { DriverCancellationEmailOutcomeService } from "./driver-cancellation-email-outcome.service";
import {
  CANCELLATION_EMAIL_MAX_ATTEMPTS,
  CANCELLATION_EMAIL_QUEUE,
} from "./driver-cancellation-email.constants";
import { DriverCancellationEmailQueue } from "./driver-cancellation-email.queue";
import { DriverCancellationEmailRepository } from "./driver-cancellation-email.repository";

const RECONCILE_INTERVAL_MS = 60_000;

/** The reconcile job on the feature queue, run every interval by its processor. */
export const CANCELLATION_EMAIL_RECONCILE_JOB = "reconcile";

const SCHEDULER_ID = "driver-cancellation-email-reconcile";

// Only known infrastructure codes are safe to log; error messages and names may contain secrets.
const reconciliationFailureSchema = z.object({
  code: z.enum([
    "ECONNREFUSED",
    "ECONNRESET",
    "ETIMEDOUT",
    "EPIPE",
    "ENOTFOUND",
    "40001",
    "40P01",
    "23503",
    "23505",
    "53300",
    "57P01",
  ]),
});

@Injectable()
export class DriverCancellationEmailReconciler implements OnApplicationBootstrap {
  private readonly logger = new Logger(DriverCancellationEmailReconciler.name);
  private running = false;
  constructor(
    @InjectQueue(CANCELLATION_EMAIL_QUEUE) private readonly bullQueue: Queue,
    private readonly emails: DriverCancellationEmailRepository,
    private readonly queue: DriverCancellationEmailQueue,
    private readonly outcomes: DriverCancellationEmailOutcomeService
  ) {}

  /**
   * Registers the recurring reconcile job (worker processes only, through
   * `workerProviders`). The queue's processor calls `runOnce`.
   */
  async onApplicationBootstrap() {
    try {
      await scheduleRecurringJob(this.bullQueue, {
        schedulerId: SCHEDULER_ID,
        jobName: CANCELLATION_EMAIL_RECONCILE_JOB,
        everyMs: RECONCILE_INTERVAL_MS,
        runAtStartup: true,
      });
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule driver-cancellation-email-reconcile",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  /** Recover committed intents and expired claims in bounded batches; failures never undo cancellation. */
  async runOnce() {
    if (this.running) {
      return;
    }

    this.running = true;

    try {
      const pending = await this.emails.findRecoverable();

      await Promise.all(pending.map((row) => this.reconcile(row)));
    } catch (error) {
      const failure = reconciliationFailureSchema.safeParse(error);

      this.logger.error({
        message: "Cancellation email reconciliation failed",
        operation: "find_recoverable",
        failureCode: failure.success ? failure.data.code : "unclassified",
      });
    } finally {
      this.running = false;
    }
  }

  private async reconcile(intent: { requestId: string; attemptCount: number }) {
    let operation = "outcome_persistence";

    try {
      if (intent.attemptCount >= CANCELLATION_EMAIL_MAX_ATTEMPTS) {
        await this.outcomes.finishRecovery(intent.requestId);
      } else {
        operation = "queue_enqueue";
        await this.queue.enqueue(intent.requestId, intent.attemptCount);
      }
    } catch (error) {
      const failure = reconciliationFailureSchema.safeParse(error);

      this.logger.warn({
        message:
          "Cancellation email reconciliation could not dispatch an intent",
        requestId: intent.requestId,
        operation,
        failureCode: failure.success ? failure.data.code : "unclassified",
      });
    }
  }
}
