import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";

export const DRIVER_REQUEST_EMAIL_QUEUE = "driver-request-email";

export const DRIVER_REQUEST_EMAIL_JOB = "send";

export const DRIVER_REQUEST_EMAIL_ATTEMPTS = 3;

export const DRIVER_REQUEST_EMAIL_BACKOFF_MS = 30_000;

@Injectable()
export class RequestEmailQueue {
  constructor(
    @InjectQueue(DRIVER_REQUEST_EMAIL_QUEUE) private readonly bullQueue: Queue
  ) {}

  async enqueue(dispatchId: string) {
    await this.bullQueue.add(
      DRIVER_REQUEST_EMAIL_JOB,
      { dispatchId },
      {
        jobId: dispatchId,
        attempts: DRIVER_REQUEST_EMAIL_ATTEMPTS,
        backoff: {
          type: "exponential",
          delay: DRIVER_REQUEST_EMAIL_BACKOFF_MS,
        },
        removeOnComplete: true,
        removeOnFail: true,
      }
    );
  }
}
