import { TZDate } from "@date-fns/tz";
import { Temporal } from "@js-temporal/polyfill";
import { format } from "date-fns";

import type { DeliveryStop, StopMilestoneKind } from "../deliveries.types";

/**
 * Converts a UTC timestamp to the stop's local datetime input value.
 * Inputs edit wall-clock values without an offset, so converting explicitly
 * prevents the browser's time zone from shifting the displayed stop time.
 * Preserves saved precision; missing timestamps become empty inputs.
 * @throws {RangeError} If the timestamp or time zone cannot be interpreted.
 * @example
 * // Before: "2026-09-24T07:00:00Z", timeZone = "Europe/Skopje"
 * // After: "2026-09-24T09:00:00"
 * // Before: null -> After: ""
 */
export function utcTimestampToStopLocalDateTime(
  value: string | null,
  timeZone: string
) {
  if (!value) {
    return "";
  }

  return Temporal.Instant.from(value)
    .toZonedDateTimeISO(timeZone)
    .toPlainDateTime()
    .toString();
}

/**
 * Converts local datetime input to UTC; rejects ambiguous or nonexistent DST times.
 * The API stores instants, but users enter times in the stop's zone. Rejecting
 * DST gaps and folds avoids silently shifting a time or choosing one of two
 * possible instants. Unchanged saved fold times use the progress-specific converter.
 * @throws {RangeError} If the input is invalid or does not identify exactly one instant.
 * @example
 * // Before: "2026-09-24T09:00:00", timeZone = "Europe/Skopje"
 * // After: "2026-09-24T07:00:00Z"
 */
export function stopLocalDateTimeToUtcTimestamp(
  value: string,
  timeZone: string
) {
  return Temporal.PlainDateTime.from(value)
    .toZonedDateTime(timeZone, { disambiguation: "reject" })
    .toInstant()
    .toString();
}

/**
 * Checks whether the runtime's Intl formatter accepts a stop's time zone.
 * Availability and display callers use this to block invalid-zone editing or
 * show a fallback instead of letting formatter exceptions break the editor.
 * This checks runtime support, not the stop's location or a timestamp's validity.
 */
export function isValidStopTimeZone(timeZone: string): boolean {
  try {
    const formatter = new Intl.DateTimeFormat("en", { timeZone });

    return formatter.resolvedOptions().timeZone.length > 0;
  } catch {
    return false;
  }
}

export type StopProgressTime = {
  display: string;
  exact: string;
};

/**
 * Creates a date whose calendar and clock fields use the stop's time zone.
 * Bridges stored instants to date-fns formatting: a plain Date would expose the
 * viewer's zone and could display the wrong calendar day or hour for the stop.
 * @example
 * // Before: "2026-09-24T07:00:00Z", timeZone = "Europe/Skopje"
 * // After: a TZDate with local fields 2026-09-24, 09:00 (the same UTC instant)
 */
export function utcTimestampToStopZonedDate(
  value: string,
  timeZone: string
): TZDate {
  return new TZDate(value, timeZone);
}

/**
 * Formats the time-zone abbreviation observed at a particular instant.
 * Abbreviations can change with daylight saving, so labels must use the displayed
 * timestamp rather than today's offset or a fixed abbreviation for the zone.
 * @throws {RangeError} If Intl cannot format the supplied timestamp or time zone.
 * @example
 * // Before: "2026-07-01T12:00:00Z", timeZone = "America/New_York"
 * // After: "EDT" (a winter instant produces "EST")
 */
export function formatStopTimeZoneAbbreviation(
  value: string,
  timeZone: string
): string {
  return (
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "short",
    })
      .formatToParts(new Date(value))
      .find((part) => part.type === "timeZoneName")?.value ?? timeZone
  );
}

/**
 * Formats a timestamp for display while retaining its exact UTC value.
 * Human-readable labels use stop-local time; time elements and tooltips retain
 * the precise instant. If formatting fails, the raw value remains visible with
 * a warning instead of hiding recorded progress or crashing the stop list.
 * @example
 * // Before: "2026-09-24T07:00:00Z", timeZone = "UTC"
 * // After: { display: "Sep 24, 2026, 7:00 AM UTC", exact: "2026-09-24T07:00:00Z" }
 * // Before: null -> After: null
 */
export function formatStopProgressTimestamp(
  value: string | null,
  timeZone: string
): StopProgressTime | null {
  if (!value) {
    return null;
  }

  try {
    const instant = Temporal.Instant.from(value);
    const zonedDate = utcTimestampToStopZonedDate(instant.toString(), timeZone);
    const display = `${format(zonedDate, "MMM d, yyyy, h:mm a")} ${formatStopTimeZoneAbbreviation(instant.toString(), timeZone)}`;

    return { display, exact: instant.toString() };
  } catch {
    return {
      display: `${value} (time zone unavailable: ${timeZone})`,
      exact: value,
    };
  }
}

/**
 * Checks a proposed instant against the other milestone using chronological
 * ordering, independent of time zones or timestamp spelling. Arrival may equal
 * departure but cannot follow it. Used for both manual and current-time saves;
 * the API still enforces the rule when concurrent changes reach the server.
 * Returns a user-facing error, or null when valid; a missing sibling is allowed.
 */
export function validateStopMilestoneTimestamp(
  stop: DeliveryStop,
  type: StopMilestoneKind,
  value: string
): string | null {
  let proposed: Temporal.Instant;

  try {
    proposed = Temporal.Instant.from(value);
  } catch {
    return "Enter a valid timestamp.";
  }

  const other = type === "arrival" ? stop.departedAt : stop.arrivedAt;

  if (!other) {
    return null;
  }

  let comparison: number;

  try {
    comparison = Temporal.Instant.compare(
      proposed,
      Temporal.Instant.from(other)
    );
  } catch {
    return "The existing stop timestamp is invalid.";
  }

  if (type === "arrival" && comparison > 0) {
    return "Arrival cannot be after departure.";
  }

  if (type === "departure" && comparison < 0) {
    return "Departure cannot be before arrival.";
  }

  return null;
}

/**
 * Keeps the opening instant, local value, and zone together so unchanged input
 * can recover the exact saved time, including precision and its side of a DST fold.
 */
export type OriginalStopTime = {
  instant: string;
  localValue: string;
  timeZone: string;
};

/**
 * Converts edited local time to UTC, preserving an unchanged saved instant.
 * Re-parsing a saved fold time would be ambiguous even though its original UTC
 * instant is known. Reuse that instant only when both the local value and zone
 * match; actual edits must go through strict DST conversion.
 * @throws {RangeError} If a timestamp is invalid or edited input is ambiguous or nonexistent.
 * @example
 * // Before: "2026-09-24T09:00:00" in "Europe/Skopje", originalTime = null
 * // After: "2026-09-24T07:00:00Z"
 */
export function stopProgressLocalDateTimeToUtcTimestamp(
  localValue: string,
  timeZone: string,
  originalTime: OriginalStopTime | null
): string {
  if (
    originalTime &&
    originalTime.localValue === localValue &&
    originalTime.timeZone === timeZone
  ) {
    return Temporal.Instant.from(originalTime.instant).toString();
  }

  return stopLocalDateTimeToUtcTimestamp(localValue, timeZone);
}

/**
 * Detects unchanged timestamps without depending on offsets or fractional-second
 * spelling, preventing equivalent values from producing unnecessary corrections.
 * Two missing values are equal; invalid timestamps are treated as unequal.
 */
export function areTimestampsSameInstant(
  left: string | null,
  right: string | null
): boolean {
  if (left === null || right === null) {
    return left === right;
  }

  try {
    return Temporal.Instant.compare(left, right) === 0;
  } catch {
    return false;
  }
}

/**
 * Captures the system clock as a UTC timestamp when the user saves.
 * The displayed preview refreshes periodically, so submission must capture a
 * fresh instant rather than save a stale preview. Also supplies the preview clock;
 * the result never depends on the browser's local time zone.
 * @example
 * // Before: system clock is September 24, 2026 at 09:00 in Europe/Skopje
 * // After: "2026-09-24T07:00:00Z"
 */
export function getCurrentUtcTimestamp(): string {
  return Temporal.Instant.fromEpochMilliseconds(Date.now()).toString();
}
