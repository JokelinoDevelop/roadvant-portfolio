import { isValidStopTimeZone } from "../stops/stop-time";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** The bar spans 4 h before now to 20 h after. */
const SPAN_BEFORE_MS = 4 * HOUR_MS;
const SPAN_MS = 24 * HOUR_MS;
/** A window starting within this is "soon" and drawn in the accent. */
const SOON_MS = 8 * HOUR_MS;
/** Narrow windows stay visible as a short segment. */
const MIN_SEGMENT_PERCENT = 2;

export type WindowTone =
  | "soon"
  | "open"
  | "onsite"
  | "late"
  | "later"
  | "unscheduled";

/** The next-stop fields the window reads, from a list row or a detail stop. */
export type WindowStop = {
  appointmentStart: string | null;
  appointmentEnd: string | null;
  timeZone: string;
  arrivedAt: string | null;
  departedAt: string | null;
};

export type WindowBar = {
  /** Where now sits on the bar, in percent. */
  nowPercent: number;
} & (
  | { beyond: true }
  | { beyond: false; startPercent: number; widthPercent: number }
);

export type DeliveryWindowState = {
  tone: WindowTone;
  /** Leads with meaning: "in 1 h 21 m", "Late 35 m", "Wed". */
  label: string;
  bar: WindowBar | null;
};

/**
 * Where a stop's appointment window stands relative to `now`: on site, late,
 * open, soon or later, with a label and the geometry of its bar. Durations
 * are absolute, so DST changes never skew them; day labels use the stop's
 * own time zone.
 */
export function deliveryWindowState(
  stop: WindowStop,
  now: number
): DeliveryWindowState {
  const start = parseTime(stop.appointmentStart);
  const end = parseTime(stop.appointmentEnd);
  const arrived = parseTime(stop.arrivedAt);

  if (arrived !== null && stop.departedAt === null) {
    return {
      bar: segmentBar(arrived, now, now),
      label: `On site ${formatWindowDuration(now - arrived, "floor")}`,
      tone: "onsite",
    };
  }

  if (start === null && end === null) {
    return { bar: null, label: "Not scheduled", tone: "unscheduled" };
  }

  if (end !== null && end < now) {
    return {
      bar: segmentBar(start ?? end, end, now),
      label: `Late ${formatWindowDuration(now - end, "floor")}`,
      tone: "late",
    };
  }

  if (start === null || start <= now) {
    return {
      bar: segmentBar(start ?? now, end ?? now, now),
      label:
        end === null
          ? "Window open"
          : `Window open · ${formatWindowDuration(end - now, "ceil")} left`,
      tone: "open",
    };
  }

  const bar =
    start > now + SPAN_MS - SPAN_BEFORE_MS
      ? { beyond: true as const, nowPercent: percentOnSpan(now, now) }
      : segmentBar(start, end ?? start, now);

  if (start - now <= SOON_MS) {
    return {
      bar,
      label: `in ${formatWindowDuration(start - now, "ceil")}`,
      tone: "soon",
    };
  }

  return {
    bar,
    label: relativeDayLabel(start, now, stop.timeZone),
    tone: "later",
  };
}

export type AppointmentTiming = {
  tone: "early" | "on_time" | "late";
  label: string;
};

/**
 * How an arrival or departure at `instant` sits against the stop's window:
 * early before the start, late after the end, otherwise on time. Null when
 * the stop has no window to compare with.
 */
export function appointmentTiming(
  stop: Pick<WindowStop, "appointmentStart" | "appointmentEnd">,
  instant: number
): AppointmentTiming | null {
  const start = parseTime(stop.appointmentStart);
  const end = parseTime(stop.appointmentEnd);

  if (start !== null && instant < start) {
    return {
      label: `${formatWindowDuration(start - instant, "ceil")} early`,
      tone: "early",
    };
  }

  if (end !== null && instant > end) {
    return {
      label: `${formatWindowDuration(instant - end, "floor")} late`,
      tone: "late",
    };
  }

  return start === null && end === null
    ? null
    : { label: "On time", tone: "on_time" };
}

/**
 * "40 m", "1 h 21 m", "12 h", "3 d": minutes drop once the hours reach ten,
 * hours once they reach two days.
 */
export function formatWindowDuration(ms: number, rounding: "floor" | "ceil") {
  const totalMinutes = Math[rounding](Math.max(0, ms) / MINUTE_MS);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes} m`;
  }

  if (hours >= 48) {
    return `${Math.floor(hours / 24)} d`;
  }

  return minutes > 0 && hours < 10 ? `${hours} h ${minutes} m` : `${hours} h`;
}

function parseTime(value: string | null) {
  return value === null ? null : Date.parse(value);
}

function percentOnSpan(time: number, now: number) {
  const percent = ((time - (now - SPAN_BEFORE_MS)) / SPAN_MS) * 100;

  return Math.min(100, Math.max(0, percent));
}

function segmentBar(from: number, to: number, now: number): WindowBar {
  const startPercent = percentOnSpan(from, now);
  const endPercent = percentOnSpan(to, now);

  return {
    beyond: false,
    nowPercent: percentOnSpan(now, now),
    startPercent: Math.min(startPercent, 100 - MIN_SEGMENT_PERCENT),
    widthPercent: Math.max(MIN_SEGMENT_PERCENT, endPercent - startPercent),
  };
}

/**
 * "Today", "Tomorrow", a weekday within the week, else "Nov 13" — in
 * `timeZone`, or UTC when this browser does not know the zone.
 */
function relativeDayLabel(time: number, now: number, stopTimeZone: string) {
  // The API validated the zone; an older browser's Intl may still lack it.
  const timeZone = isValidStopTimeZone(stopTimeZone) ? stopTimeZone : "UTC";
  const days = localDayNumber(time, timeZone) - localDayNumber(now, timeZone);

  if (days === 0) {
    return "Today";
  }

  if (days === 1) {
    return "Tomorrow";
  }

  const options: Intl.DateTimeFormatOptions =
    days < 7
      ? { timeZone, weekday: "short" }
      : { day: "numeric", month: "short", timeZone };

  return new Intl.DateTimeFormat("en-US", options).format(time);
}

/** Days since the epoch for the calendar date `time` falls on in `timeZone`. */
function localDayNumber(time: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "numeric",
    timeZone,
    year: "numeric",
  }).formatToParts(time);

  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)?.value);

  return (
    Date.UTC(part("year"), part("month") - 1, part("day")) / (24 * HOUR_MS)
  );
}
