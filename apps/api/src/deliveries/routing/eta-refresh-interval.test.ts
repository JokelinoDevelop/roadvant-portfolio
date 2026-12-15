import { expect, describe, it } from "vitest";

import { ATTENTION_THRESHOLDS } from "../delivery/delivery-attention.thresholds";
import {
  etaRefreshIntervalMs,
  UNKNOWN_ETA_REFRESH_MS,
} from "./eta-refresh-interval";

const MINUTE = 60;
const APPROACH_ALERT_SECONDS = ATTENTION_THRESHOLDS.approachingStopMs / 1000;

describe(etaRefreshIntervalMs, () => {
  it.each([
    { remaining: 5 * 60 * MINUTE, minutes: 10 },
    { remaining: 2 * 60 * MINUTE, minutes: 10 },
    { remaining: 90 * MINUTE, minutes: 5 },
    { remaining: 44 * MINUTE, minutes: 2 },
    { remaining: 0, minutes: 2 },
  ])(
    "refreshes every $minutes min with $remaining s to go",
    ({ remaining, minutes }) => {
      expect(etaRefreshIntervalMs(remaining)).toBe(minutes * 60_000);
    }
  );

  it("keeps today's cadence without a stored route", () => {
    expect(etaRefreshIntervalMs(null)).toBe(UNKNOWN_ETA_REFRESH_MS);
  });

  it("still raises the approach alert within one short interval of 30 minutes out", () => {
    // A truck closing in at the speed the ETA assumes, refreshed at the cadence.
    let remaining = 6 * 60 * MINUTE;
    let alertedAt: number | null = null;

    while (remaining > 0 && alertedAt === null) {
      if (remaining <= APPROACH_ALERT_SECONDS) {
        alertedAt = remaining;
      }

      remaining -= etaRefreshIntervalMs(remaining) / 1000;
    }

    expect(alertedAt).not.toBeNull();

    expect(alertedAt).toBeGreaterThanOrEqual(
      APPROACH_ALERT_SECONDS - 2 * MINUTE
    );
  });
});
