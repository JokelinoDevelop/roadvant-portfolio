/**
 * How long failed jobs stay in Redis on queues whose jobs have no `jobId`:
 * long enough to inspect a failure, bounded so Redis memory cannot grow
 * without limit.
 *
 * Queues that set a `jobId` keep `removeOnFail: true` instead. BullMQ ignores
 * an `add` whose id already exists, a retained failed job included, so keeping
 * the failure would block the reconciler from queueing the work again. Their
 * failures are visible through `LoggedWorkerHost` and the dispatch rows.
 */
export const FAILED_JOB_RETENTION = {
  age: 7 * 24 * 60 * 60,
  count: 1000,
} as const;
