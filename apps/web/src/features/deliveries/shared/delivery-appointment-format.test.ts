import { describe, expect, it } from "vitest";

import {
  formatStopAppointmentWindow,
  formatCompactStopAppointmentWindow,
} from "./delivery-appointment-format";

describe("delivery appointment formatting", () => {
  it("compresses a same-day appointment window in its stop timezone", () => {
    expect(
      formatCompactStopAppointmentWindow(
        {
          appointmentEnd: "2026-09-26T11:11:00Z",
          appointmentStart: "2026-09-26T10:11:00Z",
          timeZone: "America/New_York",
        },
        2026
      )
    ).toBe("Sep 26 · 6:11–7:11 AM EDT");
  });

  it("formats one-sided and unscheduled appointments", () => {
    expect(
      formatCompactStopAppointmentWindow(
        {
          appointmentEnd: null,
          appointmentStart: "2026-09-26T10:11:00Z",
          timeZone: "America/New_York",
        },
        2026
      )
    ).toBe("Starts Sep 26 · 6:11 AM EDT");

    expect(
      formatCompactStopAppointmentWindow(
        {
          appointmentEnd: "2026-09-26T11:11:00Z",
          appointmentStart: null,
          timeZone: "America/New_York",
        },
        2026
      )
    ).toBe("Ends Sep 26 · 7:11 AM EDT");

    expect(
      formatCompactStopAppointmentWindow(
        {
          appointmentEnd: null,
          appointmentStart: null,
          timeZone: "America/New_York",
        },
        2026
      )
    ).toBe("Not scheduled");
  });

  it("retains both local dates for a window crossing midnight", () => {
    expect(
      formatCompactStopAppointmentWindow(
        {
          appointmentEnd: "2026-09-27T08:30:00Z",
          appointmentStart: "2026-09-27T06:30:00Z",
          timeZone: "America/Los_Angeles",
        },
        2026
      )
    ).toBe("Sep 26 · 11:30 PM PDT – Sep 27 · 1:30 AM PDT");
  });

  it("retains both offsets across the daylight saving fall-back", () => {
    expect(
      formatCompactStopAppointmentWindow(
        {
          appointmentEnd: "2026-11-01T06:30:00Z",
          appointmentStart: "2026-11-01T05:30:00Z",
          timeZone: "America/New_York",
        },
        2026
      )
    ).toBe("Nov 1 · 1:30 AM EDT – Nov 1 · 1:30 AM EST");
  });

  it("includes the year when it differs from the reference year", () => {
    expect(
      formatCompactStopAppointmentWindow(
        {
          appointmentEnd: "2027-01-02T11:00:00Z",
          appointmentStart: "2027-01-02T10:00:00Z",
          timeZone: "America/New_York",
        },
        2026
      )
    ).toBe("Jan 2, 2027 · 5:00–6:00 AM EST");
  });

  it("spells out both endpoints for the full window form", () => {
    expect(
      formatStopAppointmentWindow({
        appointmentEnd: "2026-09-24T08:30:00.000Z",
        appointmentStart: "2026-09-24T07:00:00.000Z",
        timeZone: "Europe/Skopje",
      })
    ).toBe("Sep 24, 2026 · 9:00 AM GMT+2 – Sep 24, 2026 · 10:30 AM GMT+2");
  });

  it("always prints the year when no reference year is given", () => {
    expect(
      formatCompactStopAppointmentWindow({
        appointmentEnd: "2026-09-26T11:11:00Z",
        appointmentStart: "2026-09-26T10:11:00Z",
        timeZone: "America/New_York",
      })
    ).toBe("Sep 26, 2026 · 6:11–7:11 AM EDT");
  });
});

describe("appointment windows on the stop row and detail page", () => {
  it("compacts a same-day window without losing its stop timezone or year", () => {
    expect(
      formatCompactStopAppointmentWindow({
        appointmentEnd: "2026-09-24T08:30:00.000Z",
        appointmentStart: "2026-09-24T07:00:00.000Z",
        timeZone: "Europe/Skopje",
      })
    ).toBe("Sep 24, 2026 · 9:00–10:30 AM GMT+2");
  });

  it("keeps both dates for overnight windows", () => {
    expect(
      formatCompactStopAppointmentWindow({
        appointmentEnd: "2026-09-25T01:30:00.000Z",
        appointmentStart: "2026-09-24T21:00:00.000Z",
        timeZone: "Europe/Skopje",
      })
    ).toBe("Sep 24, 2026 · 11:00 PM GMT+2 – Sep 25, 2026 · 3:30 AM GMT+2");
  });

  it("keeps both timezone offsets when a window crosses daylight saving", () => {
    expect(
      formatCompactStopAppointmentWindow({
        appointmentEnd: "2026-11-01T06:30:00.000Z",
        appointmentStart: "2026-11-01T05:30:00.000Z",
        timeZone: "America/New_York",
      })
    ).toBe("Nov 1, 2026 · 1:30 AM EDT – Nov 1, 2026 · 1:30 AM EST");
  });

  it("formats a window in the stop timezone", () => {
    expect(
      formatStopAppointmentWindow({
        appointmentEnd: "2026-09-24T08:30:00.000Z",
        appointmentStart: "2026-09-24T07:00:00.000Z",
        timeZone: "Europe/Skopje",
      })
    ).toBe("Sep 24, 2026 · 9:00 AM GMT+2 – Sep 24, 2026 · 10:30 AM GMT+2");
  });

  it("labels a single appointment bound and an unscheduled stop", () => {
    expect(
      formatStopAppointmentWindow({
        appointmentEnd: null,
        appointmentStart: "2026-09-24T07:00:00.000Z",
        timeZone: "Europe/Skopje",
      })
    ).toBe("Starts Sep 24, 2026 · 9:00 AM GMT+2");

    expect(
      formatStopAppointmentWindow({
        appointmentEnd: "2026-09-24T08:30:00.000Z",
        appointmentStart: null,
        timeZone: "Europe/Skopje",
      })
    ).toBe("Ends Sep 24, 2026 · 10:30 AM GMT+2");

    expect(
      formatStopAppointmentWindow({
        appointmentEnd: null,
        appointmentStart: null,
        timeZone: "Europe/Skopje",
      })
    ).toBe("Not scheduled");
  });

  it("uses the named time zone across regional offsets", () => {
    expect(
      formatStopAppointmentWindow({
        appointmentEnd: null,
        appointmentStart: "2026-09-24T07:00:00.000Z",
        timeZone: "America/Los_Angeles",
      })
    ).toBe("Starts Sep 24, 2026 · 12:00 AM PDT");
  });
});
