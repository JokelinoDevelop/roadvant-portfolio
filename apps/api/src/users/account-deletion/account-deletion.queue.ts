import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";

export const ACCOUNT_DELETION_QUEUE = "account-deletion";

const ERASE_ACCOUNT_JOB = "erase-account";

const ERASURE_ATTEMPTS = 5;

const ERASURE_BACKOFF_MS = 60_000;

export type AccountErasureJob = { userId: string };

/** Queues the erasure of an account whose deletion has started. */
@Injectable()
export class AccountDeletionQueue {
  constructor(
    @InjectQueue(ACCOUNT_DELETION_QUEUE)
    private readonly bullQueue: Queue<AccountErasureJob>
  ) {}

  /** One job per account; queueing it again while it waits is ignored. */
  async enqueueErasure(userId: string) {
    await this.bullQueue.add(
      ERASE_ACCOUNT_JOB,
      { userId },
      {
        jobId: `erase-${userId}`,
        attempts: ERASURE_ATTEMPTS,
        backoff: { type: "exponential", delay: ERASURE_BACKOFF_MS },
        removeOnComplete: true,
        removeOnFail: true,
      }
    );
  }
}
