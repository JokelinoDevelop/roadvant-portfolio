import { Temporal } from "@js-temporal/polyfill";

import {
  formatStopTimeZoneAbbreviation,
  stopLocalDateTimeToUtcTimestamp,
} from "../stop-time";

/**
 * A stop's appointment as its forms hold it: the day it is on (kept apart so
 * a day can be picked before a time), and the stop-local start and end.
 */
export type AppointmentFields = {
  /** `YYYY-MM-DD` in the stop's zone; "" until a day is picked. */
  appointmentDay: string;
  /** `YYYY-MM-DDTHH:mm` in the stop's zone; "" when not set. */
  appointmentStart: string;
  appointmentEnd: string;
};

/** An appointment with the zone its local times are in. */
type ZonedAppointment = AppointmentFields & { timeZone: string };

/** The appointment windows offered in one click, in stop-local hours. */
export const APPOINTMENT_WINDOWS = [
  { id: "w6", startHour: 6, endHour: 8 },
  { id: "w7", startHour: 7, endHour: 9 },
  { id: "w9", startHour: 9, endHour: 11 },
  { id: "w12", startHour: 12, endHour: 14 },
  { id: "w15", startHour: 15, endHour: 17 },
  { id: "w18", startHour: 18, endHour: 20 },
] as const;

export type AppointmentWindow = (typeof APPOINTMENT_WINDOWS)[number];

/** First come, first served: any time that day, stored as the whole day. */
const ALL_DAY_START = "00:00";
const ALL_DAY_END = "23:59";

export type AppointmentDayOption = {
  /** `YYYY-MM-DD` in the stop's zone. */
  date: string;
  relative: "Today" | "Tomorrow";
};

/** How a stop's appointment reads, from its stored local times. */
export type AppointmentShape =
  | { kind: "none"; date: string }
  | {
      kind: "window";
      date: string;
      start: string;
      end: string;
      windowId: string | null;
    }
  | { kind: "exact"; date: string; time: string }
  | { kind: "fcfs"; date: string };

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function hourText(hour: number) {
  return `${pad(hour)}:00`;
}

const shortDay = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  day: "numeric",
  timeZone: "UTC",
});

const longDay = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** A calendar date formatted without any zone shifting it. */
function formatDate(date: string, format: Intl.DateTimeFormat) {
  return format.format(new Date(`${date}T12:00:00Z`));
}

/** "Mon 23" */
export function shortDayLabel(date: string) {
  const parts = shortDay.formatToParts(new Date(`${date}T12:00:00Z`));
  const weekday = parts.find((part) => part.type === "weekday")?.value ?? "";
  const day = parts.find((part) => part.type === "day")?.value ?? "";

  return `${weekday} ${day}`;
}

/** "Mon, Nov 23" */
export function longDayLabel(date: string) {
  return formatDate(date, longDay);
}

/** Today and tomorrow, in the stop's zone. */
export function appointmentDayOptions(
  timeZone: string,
  now: Temporal.Instant
): AppointmentDayOption[] {
  const today = now.toZonedDateTimeISO(timeZone).toPlainDate();

  return [
    { date: today.toString(), relative: "Today" },
    { date: today.add({ days: 1 }).toString(), relative: "Tomorrow" },
  ];
}

function meridiemOf(hour: number) {
  return hour % 24 < 12 ? "AM" : "PM";
}

function clockHour(hour: number) {
  return hour % 12 === 0 ? 12 : hour % 12;
}

/** "6–8 AM", "12–2 PM", "11 AM–1 PM" */
export function windowLabel(startHour: number, endHour: number) {
  return meridiemOf(startHour) === meridiemOf(endHour)
    ? `${clockHour(startHour)}–${clockHour(endHour)} ${meridiemOf(endHour)}`
    : `${clockHour(startHour)} ${meridiemOf(startHour)}–${clockHour(endHour)} ${meridiemOf(endHour)}`;
}

/** "7:00 AM" from "07:00" */
function clockLabel(time: string) {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  const meridiem = hours < 12 ? "AM" : "PM";
  const clock = hours % 12 === 0 ? 12 : hours % 12;

  return `${clock}:${pad(minutes)} ${meridiem}`;
}

function splitLocal(value: string) {
  const [date = "", time = ""] = value.split("T");

  return { date, time: time.slice(0, 5) };
}

/** The appointment the stop's local times describe. */
export function readAppointment(stop: AppointmentFields): AppointmentShape {
  if (!stop.appointmentStart) {
    return { kind: "none", date: stop.appointmentDay };
  }

  const start = splitLocal(stop.appointmentStart);

  if (!stop.appointmentEnd) {
    return { kind: "exact", date: start.date, time: start.time };
  }

  const end = splitLocal(stop.appointmentEnd);

  if (
    start.time === ALL_DAY_START &&
    end.time === ALL_DAY_END &&
    start.date === end.date
  ) {
    return { kind: "fcfs", date: start.date };
  }

  const preset = APPOINTMENT_WINDOWS.find(
    (window) =>
      start.date === end.date &&
      hourText(window.startHour) === start.time &&
      hourText(window.endHour) === end.time
  );

  return {
    kind: "window",
    date: start.date,
    start: start.time,
    end: end.time,
    windowId: preset?.id ?? null,
  };
}

/** A preset window on `date`. */
export function windowAppointment(
  date: string,
  window: AppointmentWindow
): AppointmentFields {
  return {
    appointmentDay: date,
    appointmentStart: `${date}T${hourText(window.startHour)}`,
    appointmentEnd: `${date}T${hourText(window.endHour)}`,
  };
}

/** One exact time on `date`. */
export function exactAppointment(
  date: string,
  time: string
): AppointmentFields {
  return {
    appointmentDay: date,
    appointmentStart: `${date}T${time}`,
    appointmentEnd: "",
  };
}

/** Any time on `date`, first come, first served. */
export function firstComeAppointment(date: string): AppointmentFields {
  return {
    appointmentDay: date,
    appointmentStart: `${date}T${ALL_DAY_START}`,
    appointmentEnd: `${date}T${ALL_DAY_END}`,
  };
}

/** The same appointment moved to another day. */
export function moveAppointmentToDay(
  stop: AppointmentFields,
  date: string
): AppointmentFields {
  const shape = readAppointment(stop);

  if (shape.kind === "none") {
    return { appointmentDay: date, appointmentStart: "", appointmentEnd: "" };
  }

  if (shape.kind === "exact") {
    return exactAppointment(date, shape.time);
  }

  if (shape.kind === "fcfs") {
    return firstComeAppointment(date);
  }

  return {
    appointmentDay: date,
    appointmentStart: `${date}T${shape.start}`,
    appointmentEnd: `${date}T${shape.end}`,
  };
}

/** Whether the stop has a complete appointment: a window, an exact time, or a whole day. */
export function hasAppointment(stop: AppointmentFields) {
  return readAppointment(stop).kind !== "none";
}

/** The zone's abbreviation on the appointment's day ("CST"), or the zone itself. */
export function zoneAbbreviation(stop: ZonedAppointment) {
  const local =
    stop.appointmentStart ||
    (stop.appointmentDay ? `${stop.appointmentDay}T12:00` : "");

  try {
    const instant = local
      ? stopLocalDateTimeToUtcTimestamp(local, stop.timeZone)
      : new Date().toISOString();

    return formatStopTimeZoneAbbreviation(instant, stop.timeZone);
  } catch {
    // A daylight-saving gap or a half-set zone: the zone name still identifies it.
    return stop.timeZone;
  }
}

/** When the stop's appointment opens and closes, as instants; null where not set or not resolvable. */
export function appointmentInstants(stop: ZonedAppointment) {
  const instant = (local: string) => {
    if (!local) {
      return null;
    }

    try {
      return Temporal.Instant.from(
        stopLocalDateTimeToUtcTimestamp(local, stop.timeZone)
      );
    } catch {
      // A daylight-saving gap: the stop's own field reports it.
      return null;
    }
  };

  const start = instant(stop.appointmentStart);

  return { start, end: instant(stop.appointmentEnd) ?? start };
}

export type TimingWarning = {
  /** "≈ 13 h drive from the pickup. Earliest arrival Tue 24 around 9 PM." */
  message: string;
  /** The first offered window the truck can make, as the one-click fix. */
  fix: AppointmentFields & { label: string };
};

/**
 * Whether a truck leaving the pickup when its appointment closes can reach
 * the drop-off before that one's closes, driving `driveSeconds`. When it
 * cannot, the earliest arrival in the drop-off's zone and the first offered
 * window that still works (that day, else the next).
 */
export function timingWarning(
  pickup: ZonedAppointment,
  dropoff: ZonedAppointment,
  driveSeconds: number
): TimingWarning | null {
  const leaves = appointmentInstants(pickup).end;
  const closes = appointmentInstants(dropoff).end;

  if (!leaves || !closes || !dropoff.timeZone) {
    return null;
  }

  const arrives = leaves.add({ seconds: driveSeconds });

  if (Temporal.Instant.compare(closes, arrives) >= 0) {
    return null;
  }

  const local = arrives.toZonedDateTimeISO(dropoff.timeZone);
  const arrivalDate = local.toPlainDate().toString();
  const arrivalHours = local.hour + local.minute / 60;

  const sameDay = APPOINTMENT_WINDOWS.find(
    (window) => window.endHour >= arrivalHours
  );

  const fixDate = sameDay
    ? arrivalDate
    : local.toPlainDate().add({ days: 1 }).toString();

  const fixWindow = sameDay ?? APPOINTMENT_WINDOWS[0];
  const hours = Math.ceil(driveSeconds / 3600);
  const roundedHour = Math.round(arrivalHours) % 24;

  return {
    message: `≈ ${hours} h drive from the pickup. Earliest arrival ${shortDayLabel(arrivalDate)} around ${clockLabel(`${pad(roundedHour)}:00`).replace(":00", "")}.`,
    fix: {
      ...windowAppointment(fixDate, fixWindow),
      label: `Move to ${shortDayLabel(fixDate)} ${windowLabel(fixWindow.startHour, fixWindow.endHour)}`,
    },
  };
}

/** A window from one stop-local time to a later one on `date`. */
export function timeWindowAppointment(
  date: string,
  start: string,
  end: string
): AppointmentFields {
  return {
    appointmentDay: date,
    appointmentStart: `${date}T${start}`,
    appointmentEnd: `${date}T${end}`,
  };
}

/** `time` plus `hours`, kept within the day: "08:00" + 2 → "10:00". */
export function laterTime(time: string, hours: number) {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const total = Math.min(hour * 60 + minute + hours * 60, 23 * 60 + 59);

  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}
