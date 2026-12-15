import { describe, expect, it } from "vitest";

import { arrivalTiming, dwellMinutes } from "./stop-visits";
import type { StopVisitInput } from "./stop-visits";

const at = (time: string) => new Date(`2026-11-01T${time}:00.000Z`);

const window = { appointmentStart: at("09:00"), appointmentEnd: at("11:00") };

function visit(overrides: Partial<StopVisitInput>): StopVisitInput {
  return {
    appointmentStart: null,
    appointmentEnd: null,
    arrivedAt: null,
    departedAt: null,
    ...overrides,
  };
}

describe(dwellMinutes, () => {
  it("rounds the time between arrival and departure to whole minutes", () => {
    expect(
      dwellMinutes(
        visit({
          arrivedAt: at("09:10"),
          departedAt: new Date(at("09:52").getTime() + 40_000),
        })
      )
    ).toBe(43);
  });

  it("is null while the driver is still at the stop or has not arrived", () => {
    expect(dwellMinutes(visit({ arrivedAt: at("09:10") }))).toBeNull();
    expect(dwellMinutes(visit({}))).toBeNull();
  });
});

describe(arrivalTiming, () => {
  it("compares the arrival with both window bounds", () => {
    expect(arrivalTiming(visit({ ...window, arrivedAt: at("08:59") }))).toBe(
      "early"
    );

    expect(arrivalTiming(visit({ ...window, arrivedAt: at("09:00") }))).toBe(
      "on_time"
    );

    expect(arrivalTiming(visit({ ...window, arrivedAt: at("11:00") }))).toBe(
      "on_time"
    );

    expect(arrivalTiming(visit({ ...window, arrivedAt: at("11:01") }))).toBe(
      "late"
    );
  });

  it("uses whichever bound an open-ended window has", () => {
    expect(
      arrivalTiming(
        visit({ appointmentEnd: at("11:00"), arrivedAt: at("06:00") })
      )
    ).toBe("on_time");

    expect(
      arrivalTiming(
        visit({ appointmentStart: at("09:00"), arrivedAt: at("23:00") })
      )
    ).toBe("on_time");
  });

  it("is null for an unfinished visit or a stop without a window", () => {
    expect(arrivalTiming(visit(window))).toBeNull();
    expect(arrivalTiming(visit({ arrivedAt: at("09:30") }))).toBeNull();
  });
});
