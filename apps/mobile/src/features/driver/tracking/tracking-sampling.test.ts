import { describe, expect, it } from "vitest";

import { selectSampledFixes } from "./tracking-sampling";

const START = Date.parse("2026-11-17T15:00:00Z");

function fixesEvery(seconds: number, count: number) {
  return Array.from({ length: count }, (_, index) => ({
    timestamp: START + index * seconds * 1000,
    coords: { latitude: 41.99, longitude: 21.42, accuracy: 8 },
  }));
}

const session = { clientStartedAt: START, lastCapturedAt: null };

describe(selectSampledFixes, () => {
  it("keeps about one fix a minute normally", () => {
    const kept = selectSampledFixes(
      session,
      fixesEvery(15, 8),
      START + 120_000
    );

    expect(kept.map((fix) => (fix.timestamp - START) / 1000)).toStrictEqual([
      0, 60,
    ]);
  });

  it("keeps every 15-second fix near a stop, still dropping jittered duplicates", () => {
    const fixes = [
      ...fixesEvery(15, 4),
      // A provider repeat two seconds after the last kept fix.
      { ...fixesEvery(15, 4)[3], timestamp: START + 47_000 },
    ];

    const kept = selectSampledFixes(
      session,
      // The repeat must be dropped even when the OS delivers fixes out of order.
      fixes.filter((fix) => fix !== undefined),
      START + 60_000,
      "precise"
    );

    expect(kept.map((fix) => (fix.timestamp - START) / 1000)).toStrictEqual([
      0, 15, 30, 45,
    ]);
  });
});
