import { expect, describe, it } from "vitest";

import {
  currentDrivingDistance,
  currentDrivingDuration,
  currentLegDistances,
  routeKey,
} from "./route-key";

const joliet = { latitude: 41.5, longitude: -88.13 };
const atlanta = { latitude: 33.734, longitude: -84.559 };
const nashville = { latitude: 36.162, longitude: -86.781 };

describe(currentDrivingDistance, () => {
  const stored = {
    drivingDistanceMeters: 1_152_000,
    drivingDistanceRouteKey: routeKey([atlanta, joliet]),
  };

  it("returns the stored distance only for the stops it was computed for", () => {
    expect(currentDrivingDistance(stored, [atlanta, joliet])).toBe(1_152_000);
    // Reordered or re-addressed stops make the stored value stale.
    expect(currentDrivingDistance(stored, [joliet, atlanta])).toBeNull();
  });

  it("never reports a distance when a stop cannot be placed", () => {
    expect(
      currentDrivingDistance(stored, [
        atlanta,
        { latitude: null, longitude: null },
      ])
    ).toBeNull();
  });
});

describe(currentDrivingDuration, () => {
  const stored = {
    drivingDurationSeconds: 41_000,
    drivingDistanceRouteKey: routeKey([atlanta, joliet]),
  };

  it("returns the stored drive time only for the stops it was computed for", () => {
    expect(currentDrivingDuration(stored, [atlanta, joliet])).toBe(41_000);
    expect(currentDrivingDuration(stored, [joliet, atlanta])).toBeNull();
  });
});

describe(currentLegDistances, () => {
  const stored = {
    drivingDistanceRouteKey: routeKey([atlanta, nashville, joliet]),
    drivingLegDistancesMeters: [400_000, 752_000],
  };

  it("gives each stop its distance from the previous stop, in plan order", () => {
    expect(
      currentLegDistances(stored, [atlanta, nashville, joliet])
    ).toStrictEqual([null, 400_000, 752_000]);
  });

  it("hides legs that no longer describe the stops", () => {
    expect(
      currentLegDistances(stored, [atlanta, joliet, nashville])
    ).toStrictEqual([null, null, null]);
  });

  it("hides legs stored before leg distances were recorded", () => {
    expect(
      currentLegDistances({ ...stored, drivingLegDistancesMeters: null }, [
        atlanta,
        nashville,
        joliet,
      ])
    ).toStrictEqual([null, null, null]);
  });
});
