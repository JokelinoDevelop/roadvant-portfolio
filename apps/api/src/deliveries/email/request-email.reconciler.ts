import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

import { scheduleRecurringJob } from "@/core/queue/recurring-job";

import {
  RequestEmailQueue,
  DRIVER_REQUEST_EMAIL_QUEUE,
} from "./request-email.queue";
import { RequestEmailDispatchRepository } from "./request-email.repository";

const RECONCILE_INTERVAL_MS = 60_000;

/** The reconcile job on the feature queue, run every interval by its processor. */
export const DRIVER_REQUEST_EMAIL_RECONCILE_JOB = "reconcile";

const SCHEDULER_ID = "driver-request-email-reconcile";

@Injectable()
export class RequestEmailReconciler implements OnApplicationBootstrap {
  private readonly logger = new Logger(RequestEmailReconciler.name);

  constructor(
    @InjectQueue(DRIVER_REQUEST_EMAIL_QUEUE) private readonly bullQueue: Queue,
    private readonly emailDispatchRepository: RequestEmailDispatchRepository,
    private readonly requestEmailQueue: RequestEmailQueue
  ) {}

  /**
   * Registers the recurring reconcile job (worker processes only, through
   * `workerProviders`). The queue's processor calls `runOnce`.
   */
  async onApplicationBootstrap() {
    try {
      await scheduleRecurringJob(this.bullQueue, {
        schedulerId: SCHEDULER_ID,
        jobName: DRIVER_REQUEST_EMAIL_RECONCILE_JOB,
        everyMs: RECONCILE_INTERVAL_MS,
        runAtStartup: true,
      });
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule driver-request-email-reconcile",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  async runOnce() {
    try {
      const ids = await this.emailDispatchRepository.findQueueableIds();

      const results = await Promise.allSettled(
        ids.map((id) => this.requestEmailQueue.enqueue(id))
      );

      for (const [index, result] of results.entries()) {
        if (result.status === "rejected") {
          this.logger.warn(
            `Could not enqueue driver request dispatch ${ids[index]}`
          );
        }
      }
    } catch (error) {
      this.logger.error("Driver request email reconciliation failed", error);
    }
  }
}
