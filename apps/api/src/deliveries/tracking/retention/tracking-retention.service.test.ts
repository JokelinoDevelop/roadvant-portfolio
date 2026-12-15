import { describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import type { TripSummaryRepository } from "../trip-summary/trip-summary.repository";
import type { TrackingRetentionRepository } from "./tracking-retention.repository";
import {
  retentionCutoff,
  TrackingRetentionService,
} from "./tracking-retention.service";

const NOW = new Date("2030-06-15T12:00:00Z");

const first = { organizationId: "org-a", deliveryId: "delivery-1" };
const second = { organizationId: "org-b", deliveryId: "delivery-2" };

function createService() {
  const retention = mock<TrackingRetentionRepository>();
  const tripSummary = mock<TripSummaryRepository>();

  retention.findExpired.mockResolvedValue([first, second]);
  retention.lockIfExpired.mockResolvedValue(true);
  tripSummary.listSamples.mockResolvedValue([]);

  const service = new TrackingRetentionService(retention, tripSummary);

  return { service, retention, tripSummary };
}

describe(TrackingRetentionService, () => {
  it("purges the remaining deliveries when one fails, and skips the failed one for the rest of the run", async () => {
    const { service, retention, tripSummary } = createService();

    tripSummary.listSamples.mockRejectedValueOnce(
      new Error("Statement timeout")
    );

    const failedIds = new Set<string>();

    await expect(service.purgeBatch(NOW, failedIds)).resolves.toBe(2);

    expect(retention.deleteSessions).toHaveBeenCalledExactlyOnceWith(second);
    expect(failedIds).toStrictEqual(new Set(["delivery-1"]));

    await service.purgeBatch(NOW, failedIds);

    expect(retention.findExpired).toHaveBeenLastCalledWith(
      retentionCutoff(NOW),
      expect.any(Number),
      ["delivery-1"]
    );
  });

  it("leaves a delivery alone when the recheck under the lock finds it no longer expired", async () => {
    const { service, retention } = createService();
    retention.lockIfExpired.mockResolvedValue(false);

    await service.purgeBatch(NOW, new Set());

    expect(retention.saveRouteSummary).not.toHaveBeenCalled();
    expect(retention.deleteSessions).not.toHaveBeenCalled();
  });

  it("cuts off exactly the retention period before now", () => {
    expect(retentionCutoff(NOW)).toStrictEqual(
      new Date("2027-06-15T12:00:00Z")
    );
  });
});
