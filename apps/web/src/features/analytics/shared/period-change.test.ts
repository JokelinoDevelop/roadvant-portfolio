import { describe, expect, it } from "vitest";

import { percentChange, pointChange, rangeDays } from "./period-change";

describe(percentChange, () => {
  it("rounds the change and has none against an empty previous range", () => {
    expect(percentChange(123, 113)).toBe(9);
    expect(percentChange(90, 100)).toBe(-10);
    expect(percentChange(5, 0)).toBeNull();
    expect(percentChange(5, null)).toBeNull();
  });

  it("reads a smaller loss as a rise", () => {
    expect(percentChange(-50, -100)).toBe(50);
  });
});

describe(pointChange, () => {
  it("compares rates in points, and not when one is unmeasured", () => {
    expect(pointChange(93.4, 94.6)).toBe(-1);
    expect(pointChange(93, null)).toBeNull();
  });
});

describe(rangeDays, () => {
  it("counts both ends, across a daylight-saving change", () => {
    expect(rangeDays("2026-10-26", "2026-11-24")).toBe(30);
  });
});
