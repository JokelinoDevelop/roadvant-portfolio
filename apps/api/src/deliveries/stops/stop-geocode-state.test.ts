import { describe, expect, it } from "vitest";

import { geocodeStateForStop } from "./stop-geocode-state";

const address = {
  street: "1 Dock Rd",
  city: "Atlanta",
  region: "GA",
  postalCode: "30301",
  country: "US",
};

const location = {
  ...address,
  latitude: 33.75,
  longitude: -84.39,
  geocodeStatus: "resolved" as const,
};

describe(geocodeStateForStop, () => {
  it("reuses a resolved location's coordinates for a stop at its address", () => {
    expect(geocodeStateForStop(undefined, address, location)).toStrictEqual({
      latitude: 33.75,
      longitude: -84.39,
      geocodeStatus: "resolved",
    });
  });

  it("looks a picked stop up again once its address differs from the location", () => {
    expect(
      geocodeStateForStop(
        undefined,
        { ...address, street: "2 Dock Rd" },
        location
      )
    ).toStrictEqual({
      latitude: null,
      longitude: null,
      geocodeStatus: "pending",
    });
  });

  it("waits for a lookup while the picked location is still pending", () => {
    expect(
      geocodeStateForStop(undefined, address, {
        ...location,
        latitude: null,
        longitude: null,
        geocodeStatus: "pending",
      })
    ).toMatchObject({ geocodeStatus: "pending" });
  });

  it("keeps a saved stop's own coordinates after its location was moved", () => {
    const savedStop = {
      ...address,
      latitude: 33.75,
      longitude: -84.39,
      geocodeStatus: "resolved" as const,
    };

    const movedLocation = {
      ...location,
      street: "500 New Rd",
      latitude: 34.1,
      longitude: -84,
    };

    expect(
      geocodeStateForStop(savedStop, address, movedLocation)
    ).toStrictEqual({
      latitude: 33.75,
      longitude: -84.39,
      geocodeStatus: "resolved",
    });
  });

  it("places a stop whose own lookup failed once it is picked from a resolved location there", () => {
    const failedStop = {
      ...address,
      latitude: null,
      longitude: null,
      geocodeStatus: "failed" as const,
    };

    expect(geocodeStateForStop(failedStop, address, location)).toStrictEqual({
      latitude: 33.75,
      longitude: -84.39,
      geocodeStatus: "resolved",
    });
  });
});
