import { describe, expect, it } from "vitest";

import { countDriverRuns, summarizeLaneRates } from "./lane-rates";

describe(summarizeLaneRates, () => {
  it("gives the range and the median rounded to whole dollars", () => {
    expect(summarizeLaneRates([250_000, 240_000, 245_050])).toStrictEqual({
      lowCents: 240_000,
      highCents: 250_000,
      suggestedCents: 245_100,
    });
  });

  it("takes the middle two's mean for an even count", () => {
    expect(summarizeLaneRates([100_000, 120_000])?.suggestedCents).toBe(
      110_000
    );
  });

  it("has nothing to suggest without a rate", () => {
    expect(summarizeLaneRates([])).toBeNull();
  });
});

describe(countDriverRuns, () => {
  it("counts loads per roster driver, most first, ignoring loads without one", () => {
    expect(countDriverRuns(["b", null, "a", "b", "a", "b"])).toStrictEqual([
      { rosterDriverId: "b", loadCount: 3 },
      { rosterDriverId: "a", loadCount: 2 },
    ]);
  });
});
