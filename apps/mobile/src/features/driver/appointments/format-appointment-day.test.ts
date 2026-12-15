// @vitest-environment node
import { describe, expect, it } from "vitest";

import { formatAppointmentDay } from "./format-appointment-day";

// A date tile on the wrong day sends the driver to a pickup a day early or late.
describe("appointment day tile", () => {
  it("uses the stop's calendar day when it differs from UTC", () => {
    expect(
      formatAppointmentDay({
        appointmentStart: "2026-11-13T03:30:00Z",
        appointmentEnd: null,
        timeZone: "America/Chicago",
      })
    ).toStrictEqual({ weekday: "Thu", day: "12" });
  });

  it("falls back to the window end when only the end is known", () => {
    expect(
      formatAppointmentDay({
        appointmentStart: null,
        appointmentEnd: "2026-11-14T10:00:00Z",
        timeZone: "Europe/Amsterdam",
      })
    ).toStrictEqual({ weekday: "Sat", day: "14" });
  });

  it("shows no day rather than guessing when the zone is invalid", () => {
    expect(
      formatAppointmentDay({
        appointmentStart: "2026-11-14T10:00:00Z",
        appointmentEnd: null,
        timeZone: "Not/AZone",
      })
    ).toBeNull();
  });
});
