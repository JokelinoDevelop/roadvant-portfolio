import { describe, expect, it } from "vitest";

import { groupTimeZones } from "./group-time-zones";

describe("stop time zone groups", () => {
  it("puts America first and retains saved aliases and all other selectable zones", () => {
    const values = [
      "UTC",
      "Europe/Skopje",
      "US/Eastern",
      "America/New_York",
      "Pacific/Honolulu",
      "Asia/Tokyo",
    ];

    const groups = groupTimeZones(values);

    expect(groups[0]).toMatchObject({
      value: "America",
      items: ["US/Eastern", "America/New_York"],
    });

    expect(groups.flatMap(({ items }) => items).toSorted()).toStrictEqual(
      values.toSorted()
    );
  });

  it("lists suggested zones first, in the order given, and only once", () => {
    const groups = groupTimeZones(
      ["America/Chicago", "America/New_York", "Asia/Tokyo"],
      ["America/New_York", "Mars/Olympus_Mons", "America/Chicago"]
    );

    expect(groups).toStrictEqual([
      { value: "Suggested", items: ["America/New_York", "America/Chicago"] },
      { value: "Asia", items: ["Asia/Tokyo"] },
    ]);
  });
});
