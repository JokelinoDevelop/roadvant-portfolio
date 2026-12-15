import type { Queue } from "bullmq";
import { describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import { RequestEmailQueue } from "./request-email.queue";

describe(RequestEmailQueue, () => {
  it("uses the durable dispatch ID as a bounded retry job ID", async () => {
    const queue = mock<Queue>();
    const producer = new RequestEmailQueue(queue);

    await producer.enqueue("dispatch-42");

    expect(queue.add).toHaveBeenCalledWith(
      "send",
      { dispatchId: "dispatch-42" },
      {
        jobId: "dispatch-42",
        attempts: 3,
        backoff: { type: "exponential", delay: 30_000 },
        removeOnComplete: true,
        removeOnFail: true,
      }
    );
  });
});
