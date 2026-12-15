// @vitest-environment node
import { describe, expect, it } from "vitest";

import { placeLabel } from "./route-labels";

const stop = (city: string | null, region: string | null) => ({
  city,
  region,
  country: null,
  locationName: "Dock 4",
  timeZone: "America/Chicago",
  appointmentStart: null,
  appointmentEnd: null,
});

// Route strips have room for "City, ST"; a spelled-out state wraps the card.
describe(placeLabel, () => {
  it("abbreviates US states, whatever their case", () => {
    expect(placeLabel(stop("Dallas", "Texas"), "-")).toBe("Dallas, TX");
    expect(placeLabel(stop("Newark", "new jersey"), "-")).toBe("Newark, NJ");
  });

  it("keeps regions it does not know, and falls back to the facility name", () => {
    expect(placeLabel(stop("Skopje", "Skopje Region"), "-")).toBe(
      "Skopje, Skopje Region"
    );

    expect(placeLabel(stop(null, null), "-")).toBe("Dock 4");
  });
});
