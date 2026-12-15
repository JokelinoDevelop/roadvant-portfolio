import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";

import { ApproachAlertsRepository } from "./approach-alerts.repository";

export const APPROACH_EMAIL_QUEUE = "approach-email";

export const APPROACH_EMAIL_JOB = "send";

const PENDING_BATCH_SIZE = 100;

export type ApproachEmailJob = { emailId: string };

/**
 * Queues pending approach emails by id; the row is the source of truth and
 * a job carries nothing else. Never throws: the reconciler queues anything
 * left pending.
 */
@Injectable()
export class ApproachEmailQueue {
  constructor(
    @InjectQueue(APPROACH_EMAIL_QUEUE) private readonly bullQueue: Queue,
    private readonly approach: ApproachAlertsRepository
  ) {}

  /**
   * Queues pending approach emails. Throws when it cannot: its outbox handler
   * retries, and the reconciler logs and tries again on its next run.
   */
  async enqueuePending() {
    const pending = await this.approach.findPendingEmailIds(PENDING_BATCH_SIZE);

    await Promise.all(
      pending.map(({ id }) =>
        this.bullQueue.add(
          APPROACH_EMAIL_JOB,
          { emailId: id } satisfies ApproachEmailJob,
          {
            attempts: 1,
            deduplication: { id: `approach-email:${id}` },
            removeOnComplete: true,
            removeOnFail: true,
          }
        )
      )
    );
  }
}
