import { describe, expect, it } from "vitest";

import {
  datedWindow,
  moveWindowToDay,
  windowEndNote,
} from "./stop-editor-appointment";

describe("stop editor appointment", () => {
  it("puts an end before its start on the next day, across a month's end", () => {
    expect(
      datedWindow({
        appointmentDay: "2026-11-30",
        appointmentEnd: "2026-11-30T01:00",
        appointmentStart: "2026-11-30T23:00",
      })
    ).toStrictEqual({
      appointmentEnd: "2026-12-01T01:00",
      appointmentStart: "2026-11-30T23:00",
    });
  });

  it("leaves a same-day window and an exact time as typed", () => {
    expect([
      datedWindow({
        appointmentDay: "2026-11-30",
        appointmentEnd: "2026-11-30T10:00",
        appointmentStart: "2026-11-30T08:00",
      }),
      datedWindow({
        appointmentDay: "2026-11-30",
        appointmentEnd: "",
        appointmentStart: "2026-11-30T08:00",
      }),
    ]).toStrictEqual([
      {
        appointmentEnd: "2026-11-30T10:00",
        appointmentStart: "2026-11-30T08:00",
      },
      { appointmentEnd: "", appointmentStart: "2026-11-30T08:00" },
    ]);
  });

  it("moves a window to another day without changing how many days it spans", () => {
    const overnight = {
      appointmentEnd: "2026-12-01T01:00",
      appointmentStart: "2026-11-30T23:00",
    };

    const moved = moveWindowToDay(overnight, "2026-12-31");

    expect([moved, windowEndNote(moved)]).toStrictEqual([
      {
        appointmentEnd: "2027-01-01T01:00",
        appointmentStart: "2026-12-31T23:00",
      },
      "Ends the next day",
    ]);
  });

  it("names the day a longer window ends on, and nothing for a same-day one", () => {
    expect([
      windowEndNote({
        appointmentEnd: "2026-12-02T17:00",
        appointmentStart: "2026-11-30T08:00",
      }),
      windowEndNote({
        appointmentEnd: "2026-11-30T17:00",
        appointmentStart: "2026-11-30T08:00",
      }),
    ]).toStrictEqual(["Ends Wed, Dec 2", null]);
  });
});
