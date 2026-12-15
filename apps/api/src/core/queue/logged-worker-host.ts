import { OnWorkerEvent, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { UnrecoverableError } from "bullmq";
import type { Job } from "bullmq";

/**
 * True once BullMQ will not run the job again. The worker emits `failed` for
 * every failed attempt, retries included, and has already counted the attempt
 * in `attemptsMade` when it does.
 */
export function isExhausted(job: Job, error: Error) {
  return (
    job.attemptsMade >= (job.opts.attempts ?? 1) ||
    error instanceof UnrecoverableError ||
    error.name === "UnrecoverableError"
  );
}

/**
 * A `WorkerHost` that logs, at `error` level, every job that has used up its
 * attempts. Each processor extends this instead of `WorkerHost`, so a job that
 * BullMQ gives up on is never silent, even on queues that remove failed jobs.
 *
 * The log carries the queue, job name and id, the attempts made and the error
 * class only: job payloads and error messages can contain email addresses or
 * one-time codes (mail servers echo the recipient), so neither is logged.
 */
export abstract class LoggedWorkerHost extends WorkerHost {
  private readonly failureLogger = new Logger(this.constructor.name);

  @OnWorkerEvent("failed")
  onFailed(job: Job | undefined, error: Error) {
    if (!job || !isExhausted(job, error)) {
      return;
    }

    this.failureLogger.error(
      `Job ${job.queueName}/${job.name} (${job.id ?? "no id"}) failed after ${job.attemptsMade} attempts: ${error.name}`
    );
  }
}
