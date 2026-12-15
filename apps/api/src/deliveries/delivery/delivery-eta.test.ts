import { describe, expect, it } from "vitest";

import { minutesFromWindow, toNextStopEta } from "./delivery-eta";

const window = {
  appointmentStart: new Date("2026-11-10T14:00:00Z"),
  appointmentEnd: new Date("2026-11-10T15:00:00Z"),
};

describe(minutesFromWindow, () => {
  it("counts minutes past the window's end as late", () => {
    expect(minutesFromWindow(new Date("2026-11-10T15:20:00Z"), window)).toBe(
      20
    );
  });

  it("counts minutes before the window's start as early", () => {
    expect(minutesFromWindow(new Date("2026-11-10T13:45:00Z"), window)).toBe(
      -15
    );
  });

  it("is zero anywhere inside the window, bounds included", () => {
    expect(minutesFromWindow(window.appointmentStart, window)).toBe(0);
    expect(minutesFromWindow(window.appointmentEnd, window)).toBe(0);
  });

  it("reads a window with one bound against that bound", () => {
    expect(
      minutesFromWindow(new Date("2026-11-10T15:10:00Z"), {
        appointmentStart: null,
        appointmentEnd: window.appointmentEnd,
      })
    ).toBe(10);

    expect(
      minutesFromWindow(new Date("2026-11-10T16:00:00Z"), {
        appointmentStart: window.appointmentStart,
        appointmentEnd: null,
      })
    ).toBe(0);
  });

  it("is unknown for a stop without a window", () => {
    expect(
      minutesFromWindow(new Date("2026-11-10T16:00:00Z"), {
        appointmentStart: null,
        appointmentEnd: null,
      })
    ).toBeNull();
  });
});

describe(toNextStopEta, () => {
  const basedOnLocationAt = new Date("2026-11-10T14:30:00Z");
  const at = new Date("2026-11-10T15:20:00Z");

  it("is unknown without an ETA, however the window reads", () => {
    expect(toNextStopEta(null, basedOnLocationAt, window)).toBeNull();
    expect(toNextStopEta(at, null, window)).toBeNull();
  });

  it("carries the ETA with its source location and window offset", () => {
    expect(toNextStopEta(at, basedOnLocationAt, window)).toStrictEqual({
      at,
      basedOnLocationAt,
      minutesFromWindow: 20,
    });
  });
});
