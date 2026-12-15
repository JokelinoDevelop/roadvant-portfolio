import { describe, expect, it } from "vitest";

import { estimatedDriveSeconds, estimatedRoadMeters } from "./estimated-drive";

describe(estimatedDriveSeconds, () => {
  it("stretches the straight line by the road factor at 80 km/h", () => {
    // 100 km straight is 130 km of road: 1 h 37.5 min.
    expect(estimatedDriveSeconds(100_000)).toBe(5850);
    expect(estimatedRoadMeters(100_000)).toBe(130_000);
  });
});
