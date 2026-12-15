import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";

import { CANCELLATION_EMAIL_QUEUE } from "./driver-cancellation-email.constants";

@Injectable()
export class DriverCancellationEmailQueue {
  constructor(
    @InjectQueue(CANCELLATION_EMAIL_QUEUE) private readonly queue: Queue
  ) {}

  /** Database deadlines and attempt counts own retries; completed/stale jobs never reset them. */
  async enqueue(requestId: string, attemptCount: number) {
    await this.queue.add(
      "send",
      { requestId },
      {
        jobId: `${requestId}-${attemptCount}`,
        attempts: 1,
        removeOnComplete: true,
        removeOnFail: true,
      }
    );
  }
}
