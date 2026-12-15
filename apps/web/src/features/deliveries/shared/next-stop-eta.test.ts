import { describe, expect, it } from "vitest";

import { describeNextStopEta } from "./next-stop-eta";
import type { NextStopEtaData } from "./next-stop-eta";

const now = Date.parse("2026-11-10T17:20:00.000Z"); // 11:20 AM in Chicago

function eta(overrides: Partial<NextStopEtaData>): NextStopEtaData {
  return {
    at: "2026-11-10T20:20:00.000Z",
    basedOnLocationAt: "2026-11-10T17:18:00.000Z",
    minutesFromWindow: null,
    ...overrides,
  };
}

describe(describeNextStopEta, () => {
  it("shows the ETA in the organization's time zone with how late it runs", () => {
    expect(
      describeNextStopEta(
        eta({ minutesFromWindow: 80 }),
        "America/Chicago",
        now
      )
    ).toStrictEqual({
      basis: "Based on the driver's location at 11:18 AM",
      label: "ETA 2:20 PM CST",
      timing: { label: "1 h 20 m late", tone: "late" },
    });
  });

  it("reads early, on-time and window-less ETAs", () => {
    const chicago = "America/Chicago";

    expect(
      describeNextStopEta(eta({ minutesFromWindow: -15 }), chicago, now).timing
    ).toStrictEqual({ label: "15 m early", tone: "early" });

    expect(
      describeNextStopEta(eta({ minutesFromWindow: 0 }), chicago, now).timing
    ).toStrictEqual({ label: "On time", tone: "on_time" });

    expect(describeNextStopEta(eta({}), chicago, now).timing).toBeNull();
  });

  it("names the weekday when the ETA falls on another local day", () => {
    expect(
      describeNextStopEta(
        eta({ at: "2026-11-11T14:00:00.000Z" }),
        "America/Chicago",
        now
      ).label
    ).toBe("ETA Wed 8:00 AM CST");
  });
});
