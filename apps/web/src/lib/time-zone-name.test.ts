import { describe, expect, it } from "vitest";

import {
  describeTimeZone,
  formatTimeInZone,
  formatTimeZoneName,
  timeZoneMatches,
} from "./time-zone-name";

describe("time zone names", () => {
  it.each([
    ["America/Chicago", "Central Time (Chicago)"],
    // Arizona keeps standard time all year, which its name has to say.
    ["America/Phoenix", "Mountain Standard Time (Phoenix)"],
    ["America/Indiana/Knox", "Central Time (Knox, Indiana)"],
    ["Europe/Skopje", "Central European Time (Skopje)"],
    // An alias names no city, and UTC is not called GMT.
    ["US/Eastern", "Eastern Time"],
    ["UTC", "UTC"],
  ])("labels %s as %s", (timeZone, label) => {
    expect(describeTimeZone(timeZone).label).toBe(label);
  });

  it("shows a saved zone the runtime does not know as it was saved", () => {
    expect(describeTimeZone("Mars/Olympus_Mons").label).toBe(
      "Mars/Olympus Mons"
    );

    expect(formatTimeInZone("Mars/Olympus_Mons", new Date())).toBe("");
  });

  it("names the zone without its city for a sentence", () => {
    expect(formatTimeZoneName("America/Chicago")).toBe("Central Time");
  });

  it("finds a zone by name, abbreviation, city or identifier", () => {
    const queries = [
      "central",
      "CST",
      "cdt",
      "CT",
      "chicago",
      "america/chicago",
      "central chicago",
    ];

    expect(
      queries.filter((query) => !timeZoneMatches("America/Chicago", query))
    ).toStrictEqual([]);

    expect(timeZoneMatches("America/Chicago", "eastern")).toBeFalsy();
    expect(timeZoneMatches("America/Chicago", "central denver")).toBeFalsy();
  });

  it("reads the clock in the zone", () => {
    const noonUtc = new Date("2026-07-01T12:00:00Z");

    expect(formatTimeInZone("America/Chicago", noonUtc)).toBe("7:00 AM");
  });
});
