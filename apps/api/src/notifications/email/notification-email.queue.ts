import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";

export const NOTIFICATION_EMAIL_QUEUE = "notification-email";

const NOTIFICATION_EMAIL_JOB = "send";

export const NOTIFICATION_EMAIL_ATTEMPTS = 3;

const NOTIFICATION_EMAIL_BACKOFF_MS = 30_000;

@Injectable()
export class NotificationEmailQueue {
  constructor(
    @InjectQueue(NOTIFICATION_EMAIL_QUEUE) private readonly bullQueue: Queue
  ) {}

  /** Queues one email by its `notification_deliveries` id; a duplicate is ignored. */
  async enqueue(emailId: string) {
    await this.bullQueue.add(
      NOTIFICATION_EMAIL_JOB,
      { emailId },
      {
        jobId: emailId,
        attempts: NOTIFICATION_EMAIL_ATTEMPTS,
        backoff: { type: "exponential", delay: NOTIFICATION_EMAIL_BACKOFF_MS },
        removeOnComplete: true,
        removeOnFail: true,
      }
    );
  }
}
