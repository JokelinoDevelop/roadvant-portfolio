import { Queue } from "bullmq";

import { queueConnection } from "@/core/queue/queue.connection";
import { scheduleRecurringJob } from "@/core/queue/recurring-job";

const QUEUE_NAME = "recurring-job-integration";

const job = {
  schedulerId: "integration-reconcile",
  jobName: "reconcile",
  everyMs: 60_000,
  runAtStartup: true,
};

describe("scheduleRecurringJob (integration)", () => {
  // Two queue clients stand in for two worker processes starting together.
  const firstWorker = new Queue(QUEUE_NAME, { connection: queueConnection });
  const secondWorker = new Queue(QUEUE_NAME, { connection: queueConnection });

  afterAll(async () => {
    await firstWorker.obliterate({ force: true });
    await Promise.all([firstWorker.close(), secondWorker.close()]);
  });

  it("registers one scheduler and one startup run when several workers start", async () => {
    await Promise.all([
      scheduleRecurringJob(firstWorker, job),
      scheduleRecurringJob(secondWorker, job),
    ]);

    // A restart registers again without adding a second schedule.
    await scheduleRecurringJob(firstWorker, job);

    const schedulers = await firstWorker.getJobSchedulers();

    const startupRun = await firstWorker.getJob(
      "integration-reconcile-startup"
    );

    const waiting = await firstWorker.getJobs(["waiting", "delayed"]);

    expect(schedulers.map(({ key }) => key)).toEqual(["integration-reconcile"]);
    expect(startupRun?.name).toBe("reconcile");
    // The startup run plus the first iteration, which BullMQ queues at once
    // on a scheduler's first registration (not on later ones).
    expect(waiting.filter(({ name }) => name === "reconcile")).toHaveLength(2);
  });
});
