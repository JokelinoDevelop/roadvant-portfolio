import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";

export const PUSH_QUEUE = "notification-push";

export const PUSH_SEND_JOB = "send";

export const PUSH_RECEIPTS_JOB = "receipts";

export const PUSH_ATTEMPTS = 3;

const PUSH_BACKOFF_MS = 30_000;

/** Expo publishes delivery receipts some minutes after a send. */
const RECEIPT_CHECK_DELAY_MS = 15 * 60_000;

/** One sent message's receipt id and the token it went to. */
export type PushTicketRef = { ticketId: string; pushTokenId: string };

@Injectable()
export class PushQueue {
  constructor(@InjectQueue(PUSH_QUEUE) private readonly bullQueue: Queue) {}

  /** Queues one push by its `notification_deliveries` id; a duplicate is ignored. */
  async enqueue(pushId: string) {
    await this.bullQueue.add(
      PUSH_SEND_JOB,
      { pushId },
      {
        jobId: pushId,
        attempts: PUSH_ATTEMPTS,
        backoff: { type: "exponential", delay: PUSH_BACKOFF_MS },
        removeOnComplete: true,
        removeOnFail: true,
      }
    );
  }

  /** Checks a send's receipts later, to forget tokens of uninstalled apps. */
  async enqueueReceiptCheck(pushId: string, tickets: PushTicketRef[]) {
    await this.bullQueue.add(
      PUSH_RECEIPTS_JOB,
      { tickets },
      {
        jobId: `receipts:${pushId}`,
        delay: RECEIPT_CHECK_DELAY_MS,
        attempts: PUSH_ATTEMPTS,
        backoff: { type: "exponential", delay: PUSH_BACKOFF_MS },
        removeOnComplete: true,
        removeOnFail: true,
      }
    );
  }
}
