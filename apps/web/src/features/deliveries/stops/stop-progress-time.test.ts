import { describe, expect, it } from "vitest";

import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import {
  formatStopProgressTimestamp,
  stopLocalDateTimeToUtcTimestamp,
  utcTimestampToStopLocalDateTime,
  validateStopMilestoneTimestamp,
} from "./stop-time";

const pickup = createDeliveryFixture().stops.find(
  (stop) => stop.id === "stop-1"
);

if (!pickup) {
  throw new Error("Missing pickup fixture");
}

describe("stop progress time", () => {
  it("preserves sub-second precision when converting stop-local time", () => {
    expect(
      stopLocalDateTimeToUtcTimestamp(
        "2026-09-24T09:00:12.345",
        "Europe/Skopje"
      )
    ).toBe("2026-09-24T07:00:12.345Z");

    expect(
      utcTimestampToStopLocalDateTime(
        "2026-09-24T07:00:12.345Z",
        "Europe/Skopje"
      )
    ).toBe("2026-09-24T09:00:12.345");
  });

  it("rejects nonexistent and repeated local times", () => {
    expect(() =>
      stopLocalDateTimeToUtcTimestamp("2026-03-29T02:30", "Europe/Skopje")
    ).toThrow(RangeError);

    expect(() =>
      stopLocalDateTimeToUtcTimestamp("2026-10-25T02:30", "Europe/Skopje")
    ).toThrow(RangeError);
  });

  it("formats recorded values for humans and keeps the exact instant", () => {
    const time = formatStopProgressTimestamp(
      "2026-09-24T07:00:12.345Z",
      "Europe/Skopje"
    );

    expect(time?.exact).toBe("2026-09-24T07:00:12.345Z");
    expect(time?.display).toMatch(/^Sep 24, 2026, 9:00 AM \S+$/u);
    expect(formatStopProgressTimestamp(null, "Europe/Skopje")).toBeNull();
  });

  it("omits sub-second precision and raw zone identifiers from the display", () => {
    const time = formatStopProgressTimestamp(
      "2026-09-24T07:00:12.345Z",
      "Europe/Skopje"
    );

    expect(time?.display).not.toContain("12.345");
    expect(time?.display).not.toContain("Europe/Skopje");
    expect(time?.display).not.toContain("UTC");
  });

  it("reports an unusable time zone instead of throwing", () => {
    expect(
      formatStopProgressTimestamp("2026-09-24T07:00:12.345Z", "Mars/Olympus")
    ).toStrictEqual({
      display: "2026-09-24T07:00:12.345Z (time zone unavailable: Mars/Olympus)",
      exact: "2026-09-24T07:00:12.345Z",
    });
  });

  it("enforces chronology while allowing equal instants and unpaired departures", () => {
    const stop = {
      ...pickup,
      arrivedAt: "2026-09-24T07:00:00.000Z",
      departedAt: "2026-09-24T08:00:00.000Z",
    };

    expect(
      validateStopMilestoneTimestamp(
        stop,
        "departure",
        "2026-09-24T06:59:00.000Z"
      )
    ).toBe("Departure cannot be before arrival.");

    expect(
      validateStopMilestoneTimestamp(
        stop,
        "departure",
        "2026-09-24T07:00:00.000Z"
      )
    ).toBeNull();

    expect(
      validateStopMilestoneTimestamp(
        stop,
        "arrival",
        "2026-09-24T08:01:00.000Z"
      )
    ).toBe("Arrival cannot be after departure.");

    expect(
      validateStopMilestoneTimestamp(
        stop,
        "arrival",
        "2026-09-24T08:00:00.000Z"
      )
    ).toBeNull();

    expect(
      validateStopMilestoneTimestamp(
        { ...stop, arrivedAt: null },
        "departure",
        "2026-09-24T06:00:00.000Z"
      )
    ).toBeNull();
  });
});
