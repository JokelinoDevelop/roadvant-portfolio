import { describe, expect, it } from "vitest";

import { legsFromRoute } from "./route-estimate.service";

describe(legsFromRoute, () => {
  it("splits the route's drive time across legs by their share of the road", () => {
    expect(legsFromRoute([300_000, 100_000], 4 * 3600)).toStrictEqual([
      { distanceMeters: 300_000, durationSeconds: 3 * 3600 },
      { distanceMeters: 100_000, durationSeconds: 3600 },
    ]);
  });

  it("gives zero time to a route with no distance", () => {
    expect(legsFromRoute([0], 30)).toStrictEqual([
      { distanceMeters: 0, durationSeconds: 0 },
    ]);
  });
});
