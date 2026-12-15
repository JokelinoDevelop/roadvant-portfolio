// @vitest-environment node
import { describe, expect, it } from "vitest";

import type { DriverDeliveryStop } from "../progress/next-delivery-step";
import { stopStatus } from "./stop-status";

function stop(overrides: Partial<DriverDeliveryStop>): DriverDeliveryStop {
  return {
    id: "stop-1",
    position: 1,
    type: "dropoff",
    locationName: "Lakeshore Paper",
    street: null,
    city: "Joliet",
    region: "IL",
    postalCode: null,
    country: null,
    timeZone: "America/Chicago",
    appointmentStart: "2026-11-11T20:00:00Z",
    appointmentEnd: "2026-11-11T22:00:00Z",
    instructions: null,
    coordinates: null,
    arrivedAt: null,
    departedAt: null,
    arrivalSource: null,
    departureSource: null,
    ...overrides,
  };
}

// A driver at the dock must see their wait, not a window countdown that hides detention.
describe(stopStatus, () => {
  const now = new Date("2026-11-11T18:30:00Z");

  it("counts toward the window while the driver is on the way", () => {
    expect(stopStatus(stop({}), now)).toStrictEqual({
      label: "Window opens in",
      figure: "1 h 30 min",
      detail: null,
      tone: "neutral",
    });
  });

  it("switches to time on site once the driver has arrived", () => {
    expect(
      stopStatus(
        stop({ arrivedAt: "2026-11-11T17:15:00Z" }),
        now,
        "America/Chicago"
      )
    ).toStrictEqual({
      label: "On site",
      figure: "1 h 15 min",
      detail: "since 11:15 AM",
      tone: "live",
    });
  });

  it("names the stop's zone when the phone keeps another clock", () => {
    expect(
      stopStatus(
        stop({ arrivedAt: "2026-11-11T17:15:00Z" }),
        now,
        "America/New_York"
      )?.detail
    ).toBe("since 11:15 AM CST");
  });

  it("warns when the window has passed before arrival", () => {
    expect(
      stopStatus(stop({}), new Date("2026-11-11T22:40:00Z"))
    ).toMatchObject({ label: "Late by", figure: "40 min", tone: "warning" });
  });
});
