import type { Queue } from "bullmq";
import { describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import { RequestEmailQueue } from "./request-email.queue";
import { RequestEmailReconciler } from "./request-email.reconciler";
import { RequestEmailDispatchRepository } from "./request-email.repository";

describe(RequestEmailReconciler, () => {
  it("re-enqueues committed queued dispatch IDs", async () => {
    const emailDispatchRepository = mock<RequestEmailDispatchRepository>();
    const requestEmailQueue = mock<RequestEmailQueue>();
    emailDispatchRepository.findQueueableIds.mockResolvedValue(["dispatch-1"]);

    const reconciler = new RequestEmailReconciler(
      mock<Queue>(),
      emailDispatchRepository,
      requestEmailQueue
    );

    await reconciler.runOnce();

    expect(requestEmailQueue.enqueue).toHaveBeenCalledExactlyOnceWith(
      "dispatch-1"
    );
  });
});
