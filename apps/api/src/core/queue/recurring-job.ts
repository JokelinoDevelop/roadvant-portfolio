import type { Queue } from "bullmq";

type RecurringJob = {
  /** Stable id of the job scheduler in Redis; never reuse it for other work. */
  schedulerId: string;
  /** The job name the queue's processor recognizes. */
  jobName: string;
  everyMs: number;
  /** Also run once now, for work that ran at startup before it was scheduled. */
  runAtStartup: boolean;
};

/**
 * Registers a job that runs every `everyMs` on `queue`, and optionally one
 * run now. Upserting is idempotent, so every worker can do it at startup and
 * Redis still runs one job per interval. The run-now job has a fixed id, so
 * workers starting together queue it once; it is removed when it finishes, so
 * the next start queues it again.
 */
export async function scheduleRecurringJob(
  queue: Queue,
  { schedulerId, jobName, everyMs, runAtStartup }: RecurringJob
) {
  await queue.upsertJobScheduler(
    schedulerId,
    { every: everyMs },
    { name: jobName, opts: { removeOnComplete: true, removeOnFail: 100 } }
  );

  if (!runAtStartup) {
    return;
  }

  await queue.add(
    jobName,
    {},
    {
      jobId: `${schedulerId}-startup`,
      removeOnComplete: true,
      removeOnFail: true,
    }
  );
}

/** Removes a recurring job, for work that has been switched off. */
export async function unscheduleRecurringJob(
  queue: Queue,
  schedulerId: string
) {
  await queue.removeJobScheduler(schedulerId);
}
