import type { DriverAppointmentInput } from "./format-driver-appointment";

const DAY_MS = 24 * 60 * 60_000;

export type RelativeAppointment = {
  /** "Today", "Tomorrow", "Yesterday", a weekday within the week, else "Nov 13". */
  day: string;
  /** The window's first time, "5:41 AM". */
  time: string;
  /** The whole window, "5:41 – 7:41 AM" or "11:00 PM – 1:00 AM"; the time alone when open-ended. */
  window: string;
  /** The stop's zone, "CST", only when its clock differs from the phone's; null otherwise. */
  zone: string | null;
};

/**
 * A stop's appointment as a driver reads it: a day relative to `now` and a
 * 12-hour time, both on the stop's own clock. Null when unscheduled or when
 * the timestamps or zone cannot be read, never a guess in device time.
 */
export function formatRelativeAppointment(
  { appointmentStart, appointmentEnd, timeZone }: DriverAppointmentInput,
  now: Date,
  deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
): RelativeAppointment | null {
  const first = appointmentStart ?? appointmentEnd;

  if (!first) {
    return null;
  }

  try {
    const start = new Date(first);

    const time = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    });

    const startTime = time.format(start);

    const window =
      appointmentStart && appointmentEnd
        ? formatWindow(time, start, new Date(appointmentEnd))
        : startTime;

    return {
      day: relativeDay(start, now, timeZone),
      time: startTime,
      window,
      zone: differingZone(start, timeZone, deviceTimeZone),
    };
  } catch {
    // Invalid timestamps or zones are never shown in the device's local time.
    return null;
  }
}

/** "5:41 – 7:41 AM" shares the meridiem; "11:00 PM – 1:00 AM" spells both. */
function formatWindow(time: Intl.DateTimeFormat, start: Date, end: Date) {
  const from = time.format(start);
  const to = time.format(end);
  const [fromClock, fromPeriod] = from.split(/\s/u);
  const [, toPeriod] = to.split(/\s/u);

  return fromPeriod && fromPeriod === toPeriod
    ? `${fromClock} – ${to}`
    : `${from} – ${to}`;
}

function relativeDay(instant: Date, now: Date, timeZone: string) {
  const days = (localDay(instant, timeZone) - localDay(now, timeZone)) / DAY_MS;

  if (days === 0) {
    return "Today";
  }

  if (days === 1) {
    return "Tomorrow";
  }

  if (days === -1) {
    return "Yesterday";
  }

  const options: Intl.DateTimeFormatOptions =
    days > 1 && days < 7
      ? { weekday: "long", timeZone }
      : { month: "short", day: "numeric", timeZone };

  return new Intl.DateTimeFormat("en-US", options).format(instant);
}

/** Midnight UTC of the calendar date `instant` falls on in `timeZone`. */
function localDay(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    timeZone,
  }).formatToParts(instant);

  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)?.value);

  return Date.UTC(part("year"), part("month") - 1, part("day"));
}

/** The stop zone's short name when its offset differs from the phone's at `instant`. */
export function differingZone(
  instant: Date,
  timeZone: string,
  deviceTimeZone: string
) {
  const offset = (zone: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      timeZoneName: "shortOffset",
    })
      .formatToParts(instant)
      .find((part) => part.type === "timeZoneName")?.value;

  if (offset(timeZone) === offset(deviceTimeZone)) {
    return null;
  }

  return (
    new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
      .formatToParts(instant)
      .find((part) => part.type === "timeZoneName")?.value ?? null
  );
}
