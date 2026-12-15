import { describe, expect, it } from "vitest";

import { stopDirectionsUrl } from "./stop-directions";

const stop = {
  id: "stop",
  position: 0,
  type: "dropoff" as const,
  locationName: "Lakeshore Paper",
  street: "720 Logistics Drive",
  city: "Joliet",
  region: "Illinois",
  postalCode: null,
  country: "United States",
  timeZone: "America/Chicago",
  appointmentStart: null,
  appointmentEnd: null,
  instructions: null,
  coordinates: null,
  arrivedAt: null,
  departedAt: null,
  arrivalSource: null,
  departureSource: null,
};

describe(stopDirectionsUrl, () => {
  it("navigates to geocoded coordinates when the stop has them", () => {
    const url = stopDirectionsUrl(
      { ...stop, coordinates: { latitude: 41.5, longitude: -88.13 } },
      "android"
    );

    expect(new URL(url ?? "").searchParams.get("destination")).toBe(
      "41.5,-88.13"
    );
  });

  it("falls back to the written address, never a guessed point", () => {
    const url = stopDirectionsUrl(stop, "ios");

    expect(new URL(url ?? "").searchParams.get("daddr")).toBe(
      "720 Logistics Drive, Joliet, Illinois, United States"
    );
  });

  it("offers nothing when the stop has neither", () => {
    expect(
      stopDirectionsUrl(
        { ...stop, street: null, city: null, region: null, country: null },
        "ios"
      )
    ).toBeNull();
  });
});
