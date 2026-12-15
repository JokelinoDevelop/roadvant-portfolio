import { describe, expect, it } from "vitest";

import { createPlannedStop } from "../../create-delivery/create-delivery-form.options";
import type { PlannedStop } from "../../create-delivery/create-delivery-form.options";
import {
  APPOINTMENT_WINDOWS,
  exactAppointment,
  firstComeAppointment,
  moveAppointmentToDay,
  readAppointment,
  timingWarning,
  windowAppointment,
  windowLabel,
} from "./stop-window";

function stopAt(timeZone: string, fields: Partial<PlannedStop>): PlannedStop {
  return { ...createPlannedStop("dropoff", timeZone), ...fields };
}

function preset(id: string) {
  const window = APPOINTMENT_WINDOWS.find((candidate) => candidate.id === id);

  if (!window) {
    throw new Error(`No preset window ${id}`);
  }

  return window;
}

const sevenToNine = preset("w7");
const sixToEight = preset("w18");

describe(readAppointment, () => {
  it("reads a preset window, an exact time and a whole day back from the stored times", () => {
    const window = stopAt(
      "America/Chicago",
      windowAppointment("2026-11-23", sevenToNine)
    );

    const exact = stopAt(
      "America/Chicago",
      exactAppointment("2026-11-24", "10:30")
    );

    const allDay = stopAt(
      "America/Chicago",
      firstComeAppointment("2026-11-25")
    );

    expect(readAppointment(window)).toMatchObject({
      kind: "window",
      date: "2026-11-23",
      windowId: "w7",
    });

    expect(readAppointment(exact)).toStrictEqual({
      kind: "exact",
      date: "2026-11-24",
      time: "10:30",
    });

    expect(readAppointment(allDay)).toStrictEqual({
      kind: "fcfs",
      date: "2026-11-25",
    });
  });

  it("keeps a day picked before its window", () => {
    expect(
      readAppointment(stopAt("UTC", { appointmentDay: "2026-11-23" }))
    ).toStrictEqual({
      kind: "none",
      date: "2026-11-23",
    });
  });
});

describe(moveAppointmentToDay, () => {
  it("moves the same window to another day", () => {
    const stop = stopAt("UTC", windowAppointment("2026-11-23", sevenToNine));

    expect(moveAppointmentToDay(stop, "2026-11-26")).toStrictEqual({
      appointmentDay: "2026-11-26",
      appointmentStart: "2026-11-26T07:00",
      appointmentEnd: "2026-11-26T09:00",
    });
  });
});

describe(windowLabel, () => {
  it("names the meridiem once when both ends share it", () => {
    expect(windowLabel(6, 8)).toBe("6–8 AM");
    expect(windowLabel(12, 14)).toBe("12–2 PM");
    expect(windowLabel(11, 13)).toBe("11 AM–1 PM");
  });
});

describe(timingWarning, () => {
  const pickup = stopAt(
    "America/New_York",
    windowAppointment("2026-11-23", sevenToNine)
  );

  it("warns when the drive from the pickup cannot make the drop-off window, with the first window that works", () => {
    // Leaves Atlanta at 9 AM EST (14:00 UTC), 13 h drive: arrives 03:00 UTC, 9 PM CST.
    const dropoff = stopAt(
      "America/Chicago",
      windowAppointment("2026-11-23", sixToEight)
    );

    const warning = timingWarning(pickup, dropoff, 13 * 3600);

    expect(warning?.message).toBe(
      "≈ 13 h drive from the pickup. Earliest arrival Mon 23 around 9 PM."
    );

    expect(warning?.fix).toMatchObject({
      label: "Move to Tue 24 6–8 AM",
      appointmentStart: "2026-11-24T06:00",
      appointmentEnd: "2026-11-24T08:00",
    });
  });

  it("stays quiet when the truck makes the window, or a window is missing", () => {
    const later = stopAt(
      "America/Chicago",
      windowAppointment("2026-11-24", sevenToNine)
    );

    const unscheduled = stopAt("America/Chicago", {});

    expect(timingWarning(pickup, later, 13 * 3600)).toBeNull();
    expect(timingWarning(pickup, unscheduled, 13 * 3600)).toBeNull();
  });
});
