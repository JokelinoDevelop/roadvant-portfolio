import { stopLocalDateTimeToUtcTimestamp } from "../stops/stop-time";

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;

/** The hour a load snoozed "until tomorrow" comes back, on the office's clock. */
const MORNING = "06:00:00";

/** An hour from now. */
export function snoozeForAnHour(now: number) {
  return new Date(now + HOUR_MS).toISOString();
}

/** Tomorrow morning on the organization's calendar. */
export function snoozeUntilTomorrow(now: number, timeZone: string) {
  // en-CA writes a date as year-month-day.
  const tomorrow = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric",
  }).format(now + DAY_MS);

  return stopLocalDateTimeToUtcTimestamp(`${tomorrow}T${MORNING}`, timeZone);
}
