// @vitest-environment node
import { describe, expect, it } from "vitest";

import { formatDriverAppointment } from "./format-driver-appointment";

// Incorrect local dates or hidden DST changes can send a driver to a stop at the wrong time.
describe("driver appointment display", () => {
  it("separates the local date, 12-hour window and timezone", () => {
    expect(
      formatDriverAppointment({
        appointmentStart: "2026-10-19T06:00:00Z",
        appointmentEnd: "2026-10-19T08:00:00Z",
        timeZone: "Europe/Amsterdam",
      })
    ).toStrictEqual({
      status: "scheduled",
      rows: [{ date: "Mon, Oct 19", time: "8:00–10:00 AM", zone: "GMT+2" }],
    });
  });

  it("converts the time in the stop zone rather than the device zone", () => {
    expect(
      formatDriverAppointment({
        appointmentStart: "2026-10-19T13:00:00Z",
        appointmentEnd: "2026-10-19T15:00:00Z",
        timeZone: "America/Chicago",
      })
    ).toStrictEqual({
      status: "scheduled",
      rows: [{ date: "Mon, Oct 19", time: "8:00–10:00 AM", zone: "CDT" }],
    });
  });

  it("pairs each time with its full date across local midnight", () => {
    expect(
      formatDriverAppointment({
        appointmentStart: "2026-10-20T04:00:00Z",
        appointmentEnd: "2026-10-20T06:00:00Z",
        timeZone: "America/Chicago",
      })
    ).toStrictEqual({
      status: "scheduled",
      rows: [
        { date: "Mon, Oct 19", time: "From 11:00 PM", zone: "CDT" },
        { date: "Tue, Oct 20", time: "Until 1:00 AM", zone: "CDT" },
      ],
    });
  });

  it("keeps a single local date when only UTC crosses midnight", () => {
    expect(
      formatDriverAppointment({
        appointmentStart: "2026-10-19T23:00:00Z",
        appointmentEnd: "2026-10-20T01:00:00Z",
        timeZone: "America/Los_Angeles",
      })
    ).toStrictEqual({
      status: "scheduled",
      rows: [{ date: "Mon, Oct 19", time: "4:00–6:00 PM", zone: "PDT" }],
    });
  });

  it("distinguishes repeated hours using separate endpoints and their offsets", () => {
    expect(
      formatDriverAppointment({
        appointmentStart: "2026-11-01T05:30:00Z",
        appointmentEnd: "2026-11-01T06:30:00Z",
        timeZone: "America/New_York",
      })
    ).toStrictEqual({
      status: "scheduled",
      rows: [
        { date: "Sun, Nov 1", time: "From 1:30 AM", zone: "EDT (GMT-4)" },
        { date: "Sun, Nov 1", time: "Until 1:30 AM", zone: "EST (GMT-5)" },
      ],
    });
  });

  it("shows numeric offsets when European fallback hours repeat", () => {
    expect(
      formatDriverAppointment({
        appointmentStart: "2026-10-25T00:30:00Z",
        appointmentEnd: "2026-10-25T01:30:00Z",
        timeZone: "Europe/Amsterdam",
      })
    ).toStrictEqual({
      status: "scheduled",
      rows: [
        { date: "Sun, Oct 25", time: "From 2:30 AM", zone: "GMT+2" },
        { date: "Sun, Oct 25", time: "Until 2:30 AM", zone: "GMT+1" },
      ],
    });
  });

  it.each([
    {
      appointmentStart: "2026-10-19T13:00:00Z",
      appointmentEnd: null,
      time: "From 8:00 AM",
    },
    {
      appointmentStart: null,
      appointmentEnd: "2026-10-19T15:00:00Z",
      time: "By 10:00 AM",
    },
  ])("does not invent a missing bound: $time", ({ time, ...bounds }) => {
    expect(
      formatDriverAppointment({ ...bounds, timeZone: "America/Chicago" })
    ).toStrictEqual({
      status: "scheduled",
      rows: [{ date: "Mon, Oct 19", time, zone: "CDT" }],
    });
  });

  it("does not invent an appointment when both bounds are missing", () => {
    expect(
      formatDriverAppointment({
        appointmentStart: null,
        appointmentEnd: null,
        timeZone: "America/Chicago",
      })
    ).toStrictEqual({ status: "unscheduled" });
  });

  it("never falls back to device time for unsupported zones or invalid dates", () => {
    expect(
      formatDriverAppointment({
        appointmentStart: "2026-10-19T13:00:00Z",
        appointmentEnd: null,
        timeZone: "Unknown/Zone",
      })
    ).toStrictEqual({ status: "unavailable" });

    expect(
      formatDriverAppointment({
        appointmentStart: "invalid",
        appointmentEnd: null,
        timeZone: "Europe/Amsterdam",
      })
    ).toStrictEqual({ status: "unavailable" });
  });

  it("pairs each endpoint with its own date across New Year", () => {
    expect(
      formatDriverAppointment({
        appointmentStart: "2027-01-01T05:30:00Z",
        appointmentEnd: "2027-01-01T06:30:00Z",
        timeZone: "America/Chicago",
      })
    ).toStrictEqual({
      status: "scheduled",
      rows: [
        { date: "Thu, Dec 31", time: "From 11:30 PM", zone: "CST" },
        { date: "Fri, Jan 1", time: "Until 12:30 AM", zone: "CST" },
      ],
    });
  });
});
