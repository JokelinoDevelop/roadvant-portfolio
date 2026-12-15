import { formatTimeInZone } from "@/lib/date-formatting";

import type { PublicStop } from "./public-tracking-progress";

/** "Joliet, Illinois"; the API rounds a stop down to its city. */
export function formatStopPlace(stop: PublicStop) {
  return (
    [stop.city, stop.region].filter(Boolean).join(", ") || "Location pending"
  );
}

/** "Joliet time", or the zone's own name when the city is not known. */
export function formatStopClockName(stop: PublicStop) {
  return stop.city ? `${stop.city} time` : stop.timeZone;
}

const dayFormatters = new Map<string, Intl.DateTimeFormat>();

function localDay(value: string, timeZone: string) {
  let formatter = dayFormatters.get(timeZone);

  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      day: "2-digit",
      month: "2-digit",
      timeZone,
      year: "numeric",
    });

    dayFormatters.set(timeZone, formatter);
  }

  // en-CA formats as YYYY-MM-DD, which Date.parse reads as UTC midnight.
  return Date.parse(formatter.format(new Date(value)));
}

const DAY_MS = 24 * 60 * 60 * 1000;

const monthDayFormatters = new Map<string, Intl.DateTimeFormat>();

/**
 * "Today", "Tomorrow", "Yesterday" or "Nov 22" for an instant's day in the
 * stop's zone, measured against `referenceAt` (the server's answer time),
 * so the label never depends on the reader's clock during rendering.
 */
export function formatStopDay(
  value: string,
  timeZone: string,
  referenceAt: string
) {
  const dayOffset = Math.round(
    (localDay(value, timeZone) - localDay(referenceAt, timeZone)) / DAY_MS
  );

  if (dayOffset === 0) {
    return "Today";
  }

  if (dayOffset === 1) {
    return "Tomorrow";
  }

  if (dayOffset === -1) {
    return "Yesterday";
  }

  let formatter = monthDayFormatters.get(timeZone);

  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      day: "numeric",
      month: "short",
      timeZone,
    });

    monthDayFormatters.set(timeZone, formatter);
  }

  return formatter.format(new Date(value));
}

/** "Today 6:05 AM", "Nov 22 9:25 AM": a stop event in the stop's zone. */
export function formatStopMoment(
  value: string,
  stop: PublicStop,
  referenceAt: string
) {
  return `${formatStopDay(value, stop.timeZone, referenceAt)} ${formatTimeInZone(value, stop.timeZone)}`;
}

/** "Today 8:30–10:30 AM", or as much of the window as is known. */
export function formatStopWindow(stop: PublicStop, referenceAt: string) {
  const { appointmentStart, appointmentEnd, timeZone } = stop;

  if (appointmentStart && appointmentEnd) {
    const startDay = formatStopDay(appointmentStart, timeZone, referenceAt);
    const endDay = formatStopDay(appointmentEnd, timeZone, referenceAt);
    const start = formatTimeInZone(appointmentStart, timeZone);
    const end = formatTimeInZone(appointmentEnd, timeZone);

    return startDay === endDay
      ? `${startDay} ${collapsePeriod(start, end)}`
      : `${startDay} ${start} – ${endDay} ${end}`;
  }

  if (appointmentStart) {
    return `From ${formatStopMoment(appointmentStart, stop, referenceAt)}`;
  }

  if (appointmentEnd) {
    return `By ${formatStopMoment(appointmentEnd, stop, referenceAt)}`;
  }

  return "Not scheduled yet";
}

/** "8:30–10:30 AM" rather than "8:30 AM–10:30 AM" when both share a period. */
function collapsePeriod(start: string, end: string) {
  // ICU may separate the period with a narrow no-break space.
  const [startClock, startPeriod] = start.split(/\s/u);
  const [, endPeriod] = end.split(/\s/u);

  return startPeriod === endPeriod
    ? `${startClock}–${end}`
    : `${start} – ${end}`;
}

/**
 * "45m", "2h 5m", "13h", "3d 4h": a span for "Opens in …" or "… late",
 * coarser as it grows so the big figure stays on one line.
 */
export function formatSpan(spanMs: number) {
  const minutes = Math.max(1, Math.round(spanMs / 60_000));

  if (minutes < 60) {
    return `${minutes}m`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const restHours = hours % 24;

    return restHours === 0 ? `${days}d` : `${days}d ${restHours}h`;
  }

  const restMinutes = minutes % 60;

  return hours >= 10 || restMinutes === 0
    ? `${hours}h`
    : `${hours}h ${restMinutes}m`;
}
