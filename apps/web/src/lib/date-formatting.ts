import { format } from "date-fns";
import type { DateRange } from "react-day-picker";

/**
 * Display rule for instants: stop appointments, arrivals and departures are
 * read in the stop's own zone (`features/deliveries/stops/stop-clock.ts`);
 * every other record time — created, updated, activity, documents, tracking
 * links, analytics — is read in the organization's zone
 * (`useOrganizationTimeZone`), labelled with the zone's abbreviation. An
 * explicit zone keeps server-rendered and hydrated output identical.
 */
const dateTimeFormatters = new Map<string, Intl.DateTimeFormat>();
const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function cachedFormatter(
  cache: Map<string, Intl.DateTimeFormat>,
  timeZone: string,
  options: Intl.DateTimeFormatOptions
) {
  let formatter = cache.get(timeZone);

  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", { ...options, timeZone });
    cache.set(timeZone, formatter);
  }

  return formatter;
}

/** "Nov 8, 2026, 3:04 PM CST": an instant in `timeZone`, labelled with it. */
export function formatDateTimeInZone(value: string | Date, timeZone: string) {
  return cachedFormatter(dateTimeFormatters, timeZone, {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    timeZoneName: "short",
    year: "numeric",
  }).format(new Date(value));
}

const unlabelledDateTimeFormatters = new Map<string, Intl.DateTimeFormat>();

/**
 * "Nov 8, 2026, 3:04 PM": an instant in `timeZone` without the zone's name.
 * Only for places that name the zone once nearby, such as a column header.
 */
export function formatUnlabelledDateTimeInZone(
  value: string | Date,
  timeZone: string
) {
  return cachedFormatter(unlabelledDateTimeFormatters, timeZone, {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

const timeFormatters = new Map<string, Intl.DateTimeFormat>();

/**
 * "3:04 PM": the clock time of an instant in `timeZone`, unlabelled. Only
 * for places where the zone is already established, such as a chat whose
 * day dividers and header put every message in the organization's day.
 */
export function formatTimeInZone(value: string | Date, timeZone: string) {
  return cachedFormatter(timeFormatters, timeZone, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

const preciseFormatters = new Map<string, Intl.DateTimeFormat>();

/**
 * "Nov 8, 3:04:05 PM CST": a GPS sample's time in `timeZone`. Seconds keep
 * two samples within one minute apart.
 */
export function formatPreciseTimeInZone(
  value: string | Date | number,
  timeZone: string
) {
  return cachedFormatter(preciseFormatters, timeZone, {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    second: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}

const shortDateTimeFormatters = new Map<string, Intl.DateTimeFormat>();

/**
 * "Nov 8, 3:04 PM": the day and clock time of an instant in `timeZone`,
 * unlabelled, for compact places where the zone is already established.
 */
export function formatShortDateTimeInZone(
  value: string | Date,
  timeZone: string
) {
  return cachedFormatter(shortDateTimeFormatters, timeZone, {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
  }).format(new Date(value));
}

/** "Nov 8, 2026": the calendar day of an instant in `timeZone`. */
export function formatDateInZone(value: string | Date, timeZone: string) {
  return cachedFormatter(dateFormatters, timeZone, {
    dateStyle: "medium",
  }).format(new Date(value));
}

export function formatCreatedRange(range: DateRange | undefined): string {
  if (!range?.from) {
    return "Select a date";
  }

  if (!range.to) {
    return `From ${format(range.from, "MMM d, yyyy")}`;
  }

  return `${format(range.from, "MMM d")} - ${format(range.to, "MMM d, yyyy")}`;
}

// The backend and URL search params store stings for the dates,
// this helper transforms those strings into a correct javascript Date object
export function toCreatedRange(
  from: string | undefined,
  to: string | undefined
): DateRange | undefined {
  if (!from) {
    return;
  }

  return { from: new Date(from), to: to ? new Date(to) : undefined };
}
