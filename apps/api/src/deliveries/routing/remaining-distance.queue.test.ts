import type { Queue } from "bullmq";
import { beforeEach, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import { RemainingDistanceQueue } from "./remaining-distance.queue";
import { RemainingDistanceRepository } from "./remaining-distance.repository";

describe(RemainingDistanceQueue, () => {
  let bullQueue: ReturnType<typeof mock<Queue>>;
  let repository: ReturnType<typeof mock<RemainingDistanceRepository>>;
  let queue: RemainingDistanceQueue;

  beforeEach(() => {
    bullQueue = mock<Queue>();
    repository = mock<RemainingDistanceRepository>();
    queue = new RemainingDistanceQueue(bullQueue, repository);
  });

  it("queues nothing for a delivery nobody is tracking", async () => {
    repository.findOpenSessionEta.mockResolvedValue(null);

    await queue.scheduleAfterNextStopChange("delivery-1");
    await queue.scheduleAfterUpload("delivery-1");

    expect(bullQueue.add).not.toHaveBeenCalled();
  });

  it("throttles upload refreshes by distance to the stop, but never next-stop changes", async () => {
    repository.findOpenSessionEta.mockResolvedValue({
      remainingDurationSeconds: 3 * 60 * 60,
    });

    await queue.scheduleAfterUpload("delivery-1");
    await queue.scheduleAfterNextStopChange("delivery-1");

    const deduplication = bullQueue.add.mock.calls.map(
      (call) => call[2]?.deduplication
    );

    expect(deduplication).toStrictEqual([
      { id: "remaining-distance:delivery-1", ttl: 10 * 60_000 },
      undefined,
    ]);
  });
});
