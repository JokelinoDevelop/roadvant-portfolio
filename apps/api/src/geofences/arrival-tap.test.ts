import { describe, expect, it } from "vitest";

import { isArrivalTapFar } from "./arrival-tap";

describe(isArrivalTapFar, () => {
  it("allows a kilometre around small arrival areas before flagging", () => {
    expect(isArrivalTapFar(900, 150)).toBeFalsy();
    expect(isArrivalTapFar(1001, 150)).toBeTruthy();
  });

  it("scales with a large facility's radius", () => {
    expect(isArrivalTapFar(1400, 500)).toBeFalsy();
    expect(isArrivalTapFar(1600, 500)).toBeTruthy();
  });

  it("uses the default radius for outlines and default circles", () => {
    expect(isArrivalTapFar(999, null)).toBeFalsy();
    expect(isArrivalTapFar(1200, null)).toBeTruthy();
  });
});
