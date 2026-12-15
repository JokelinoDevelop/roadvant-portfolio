// @vitest-environment node
import { describe, expect, it } from "vitest";

import { formatRelativeAppointment } from "./format-relative-appointment";

// "Tomorrow" on the wrong calendar day sends a driver to a pickup a day off.
describe(formatRelativeAppointment, () => {
  const now = new Date("2026-11-10T20:00:00Z");

  it("names the day on the stop's clock, not the device's", () => {
    const appointment = {
      appointmentStart: "2026-11-11T03:30:00Z",
      appointmentEnd: null,
    };

    // 03:30 UTC on the 11th is still the evening of the 10th in Chicago.
    expect(
      formatRelativeAppointment(
        { ...appointment, timeZone: "America/Chicago" },
        now,
        "America/Chicago"
      )
    ).toStrictEqual({
      day: "Today",
      time: "9:30 PM",
      window: "9:30 PM",
      zone: null,
    });

    expect(
      formatRelativeAppointment(
        { ...appointment, timeZone: "Europe/Skopje" },
        now
      )?.day
    ).toBe("Tomorrow");
  });

  it("names the stop's zone only when the phone keeps a different clock", () => {
    const appointment = {
      appointmentStart: "2026-11-11T03:30:00Z",
      appointmentEnd: null,
      timeZone: "America/Chicago",
    };

    expect(
      formatRelativeAppointment(appointment, now, "America/New_York")?.zone
    ).toBe("CST");

    expect(
      formatRelativeAppointment(appointment, now, "Etc/GMT+6")?.zone
    ).toBeNull();
  });

  it("spells both meridiems for a window that crosses midnight", () => {
    expect(
      formatRelativeAppointment(
        {
          appointmentStart: "2026-11-12T05:00:00Z",
          appointmentEnd: "2026-11-12T07:00:00Z",
          timeZone: "America/Chicago",
        },
        now
      )?.window
    ).toBe("11:00 PM – 1:00 AM");
  });

  it("shows nothing rather than device time for an invalid zone", () => {
    expect(
      formatRelativeAppointment(
        {
          appointmentStart: "2026-11-12T05:00:00Z",
          appointmentEnd: null,
          timeZone: "Not/AZone",
        },
        now
      )
    ).toBeNull();
  });
});
