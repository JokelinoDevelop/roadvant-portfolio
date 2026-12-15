import { describe, expect, it } from "vitest";

import {
  formatStopAddress,
  sortAndNumberStopsByPosition,
  getStopDisplayName,
} from "./stop-format";

describe("stop address formatting", () => {
  it("groups the locality and puts the postal code with its region", () => {
    expect(
      formatStopAddress({
        city: "Dallas",
        country: "United States",
        postalCode: "78367",
        region: "Texas",
        street: "18236 N Main Avenue",
      })
    ).toStrictEqual({
      full: "18236 N Main Avenue, Dallas, Texas 78367, United States",
      lines: ["18236 N Main Avenue", "Dallas, Texas 78367, United States"],
    });
  });

  it("omits absent parts without leaving stray separators", () => {
    expect(
      formatStopAddress({
        city: "Skopje",
        country: null,
        postalCode: "1000",
        region: null,
        street: null,
      })
    ).toStrictEqual({ full: "Skopje, 1000", lines: ["Skopje, 1000"] });

    expect(
      formatStopAddress({
        city: null,
        country: null,
        postalCode: null,
        region: null,
        street: "1 Main St",
      }).lines
    ).toStrictEqual(["1 Main St"]);

    expect(
      formatStopAddress({
        city: null,
        country: null,
        postalCode: null,
        region: null,
        street: null,
      })
    ).toStrictEqual({ full: "", lines: [] });
  });
});

describe("stop numbering", () => {
  it("derives a dense display number from the stored position", () => {
    const stops = [
      { id: "b", position: 7 },
      { id: "a", position: 2 },
    ];

    expect(sortAndNumberStopsByPosition(stops)).toStrictEqual([
      { number: 1, stop: { id: "a", position: 2 } },
      { number: 2, stop: { id: "b", position: 7 } },
    ]);
  });

  it("uses the display number for the fallback name", () => {
    const stop = { locationName: null, position: 7 };
    expect(getStopDisplayName(stop, 1)).toBe("Stop 1");
    expect(getStopDisplayName(stop)).toBe("Stop 8");

    expect(getStopDisplayName({ locationName: " Depot ", position: 7 })).toBe(
      "Depot"
    );
  });
});
