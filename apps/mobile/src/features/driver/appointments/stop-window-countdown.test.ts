import { describe, expect, it } from "vitest";

import {
  formatCountdownMinutes,
  stopWindowCountdown,
} from "./stop-window-countdown";

const window = {
  appointmentStart: "2026-11-10T10:00:00.000Z",
  appointmentEnd: "2026-11-10T12:00:00.000Z",
  timeZone: "America/Chicago",
};

const at = (iso: string) => new Date(iso);

describe(stopWindowCountdown, () => {
  it("counts to the opening, then the close, then lateness", () => {
    expect(
      stopWindowCountdown(window, at("2026-11-10T09:18:00.000Z"))
    ).toMatchObject({
      label: "Window opens in",
      minutes: 42,
    });

    expect(
      stopWindowCountdown(window, at("2026-11-10T10:00:00.000Z"))
    ).toMatchObject({
      label: "Window closes in",
      minutes: 120,
    });

    expect(
      stopWindowCountdown(window, at("2026-11-10T12:00:30.000Z"))
    ).toMatchObject({
      label: "Late by",
      minutes: 1,
    });
  });

  it("never shows zero minutes before the moment arrives", () => {
    expect(
      stopWindowCountdown(window, at("2026-11-10T09:59:59.000Z"))?.minutes
    ).toBe(1);
  });

  it("handles single-sided appointments and none", () => {
    expect(
      stopWindowCountdown(
        { ...window, appointmentStart: null },
        at("2026-11-10T13:00:00.000Z")
      )
    ).toMatchObject({ label: "Late by", minutes: 60 });

    expect(
      stopWindowCountdown(
        { ...window, appointmentStart: null, appointmentEnd: null },
        at("2026-11-10T13:00:00.000Z")
      )
    ).toBeNull();
  });
});

describe(formatCountdownMinutes, () => {
  it("switches units at an hour and at two days", () => {
    expect(formatCountdownMinutes(59)).toStrictEqual({
      value: "59",
      unit: "min",
    });

    expect(formatCountdownMinutes(185)).toStrictEqual({
      value: "3 h",
      unit: "5 min",
    });

    expect(formatCountdownMinutes(2940)).toStrictEqual({
      value: "2 d",
      unit: "1 h",
    });
  });
});
