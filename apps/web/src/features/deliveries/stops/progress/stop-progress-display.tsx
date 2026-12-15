import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { DeliveryStop, StopMilestoneKind } from "../../deliveries.types";
import { appointmentTiming } from "../../shared/delivery-window-state";
import type { AppointmentTiming } from "../../shared/delivery-window-state";
import {
  formatStopProgressTimestamp,
  isValidStopTimeZone,
  formatStopTimeZoneAbbreviation,
  utcTimestampToStopZonedDate,
} from "../stop-time";

type ProgressDisplayProps = {
  currentStop: { id: string } | undefined;
  canRecord: boolean;
  timeZone: string;
  timeZoneIsValid: boolean;
};

export function ProgressAvailability({
  currentStop,
  canRecord,
  timeZone,
  timeZoneIsValid,
}: ProgressDisplayProps) {
  return (
    <>
      {currentStop ? null : (
        <output className="text-destructive text-sm" role="alert">
          This stop is no longer on the load. Your input is preserved.
        </output>
      )}
      {currentStop && !canRecord ? (
        <output className="text-destructive text-sm">
          This load no longer allows stop progress changes.
        </output>
      ) : null}
      {timeZoneIsValid ? null : (
        <p className="text-destructive text-sm" role="alert">
          The stop time zone “{timeZone || "(missing)"}” is invalid. Progress
          changes are blocked until the stop has a valid IANA time zone.
        </p>
      )}
    </>
  );
}

type StopProgressChangedNoticeProps = {
  stopChanged: boolean;
  timeZone: string;
  isPending: boolean;
  onReview: () => void;
};

export function StopProgressChangedNotice({
  stopChanged,
  timeZone,
  isPending,
  onReview,
}: StopProgressChangedNoticeProps) {
  if (!stopChanged) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="border-warning/40 bg-warning/10 rounded-lg border p-3 text-sm"
    >
      <p>
        Stop values changed while this editor was open. The current values above
        use {timeZone || "the stop’s time zone"}; review them before saving.
      </p>
      <Button
        className="mt-3"
        disabled={isPending}
        onClick={onReview}
        type="button"
        variant="outline"
      >
        Review updated values
      </Button>
    </div>
  );
}

type ProgressRevalidationNoticeProps = {
  isFetching: boolean;
  onRetry: () => void;
  show: boolean;
};

export function ProgressRevalidationNotice({
  isFetching,
  onRetry,
  show,
}: ProgressRevalidationNoticeProps) {
  if (!show) {
    return null;
  }

  return (
    <div className="border-destructive/40 bg-destructive/5 rounded-lg border p-3 text-sm">
      <p role="alert">
        Could not confirm current stop progress. Changes are blocked until the
        delivery refreshes.
      </p>
      <Button
        className="mt-3"
        disabled={isFetching}
        onClick={onRetry}
        type="button"
        variant="outline"
      >
        {isFetching ? "Refreshing…" : "Retry refresh"}
      </Button>
    </div>
  );
}

/**
 * Formats an IANA zone as a city label and the abbreviation at the shown instant.
 * The editor makes the stop's clock explicit so users do not interpret input in
 * their own zone. The instant determines the DST abbreviation; unsupported zones
 * get a readable fallback instead of a formatter exception.
 * @example
 * // Before: timeZone = "America/New_York", instant = "2026-07-01T12:00:00Z"
 * // After: "New York time · EDT"
 */
export function formatStopTimeZoneCityAndAbbreviation(
  timeZone: string,
  instant: string
): string {
  if (!isValidStopTimeZone(timeZone)) {
    return "Time zone unavailable";
  }

  const abbreviation = formatStopTimeZoneAbbreviation(instant, timeZone);
  const city = timeZone.split("/").at(-1)?.replaceAll("_", " ") ?? timeZone;

  return `${city} time · ${abbreviation ?? timeZone}`;
}

type ProgressPreviewProps = {
  instant: string;
  timeZone: string;
  isNow: boolean;
  /** The stop's window, to say whether this time is early, on time or late. */
  appointment: Pick<DeliveryStop, "appointmentStart" | "appointmentEnd"> | null;
};

const timingTone: Record<AppointmentTiming["tone"], string> = {
  early: "text-primary-text",
  late: "text-destructive-text",
  on_time: "text-success-text",
};

/** "9:20 AM · Thursday, September 24", and how that sits against the window. */
export function ProgressPreview({
  instant,
  timeZone,
  isNow,
  appointment,
}: ProgressPreviewProps) {
  const timing = appointment
    ? appointmentTiming(appointment, Date.parse(instant))
    : null;

  const dateValue = utcTimestampToStopZonedDate(instant, timeZone);

  return (
    <p aria-live="polite" className="text-control">
      <span className="font-medium tabular-nums">
        {isNow ? "Now, " : null}
        {format(dateValue, "h:mm a")}
      </span>{" "}
      <span className="text-muted-foreground">
        · {format(dateValue, "EEEE, MMMM d")}
      </span>
      {timing ? (
        <span className={cn("font-medium", timingTone[timing.tone])}>
          {" "}
          · {timing.label}
        </span>
      ) : null}
    </p>
  );
}

/**
 * Formats a saved timestamp for the progress summary, with an empty-value label.
 * Adapts the shared timestamp formatter to text-only summaries so arrival and
 * departure use the same missing-value wording and invalid-zone fallback.
 * @example
 * // Before: "2026-09-24T07:00:00Z", timeZone = "UTC"
 * // After: "Sep 24, 2026, 7:00 AM UTC"
 * // Before: null -> After: "Not recorded"
 */
export function formatStopProgressSummaryTimestamp(
  value: string | null,
  timeZone: string
): string {
  return (
    formatStopProgressTimestamp(value, timeZone)?.display ?? "Not recorded"
  );
}

type ProgressSummaryProps = {
  currentStop: { id: string } | undefined;
  currentValue: string | null;
  siblingValue: string | null;
  timeZone: string;
  type: StopMilestoneKind;
};

/**
 * What is already on record for the stop: the time being corrected and the
 * other milestone, a line each. Nothing while neither is recorded.
 */
export function ProgressSummary({
  currentStop,
  currentValue,
  siblingValue,
  timeZone,
  type,
}: ProgressSummaryProps) {
  const recorded = type === "arrival" ? "Arrived" : "Left";
  const sibling = type === "arrival" ? "Left" : "Arrived";

  if (currentStop && currentValue === null && siblingValue === null) {
    return null;
  }

  return (
    <div className="text-muted-foreground text-control space-y-0.5">
      {currentStop ? null : (
        <p>
          Last known:{" "}
          {formatStopProgressSummaryTimestamp(currentValue, timeZone)}
        </p>
      )}
      {currentStop && currentValue ? (
        <p>
          {recorded}{" "}
          {formatStopProgressSummaryTimestamp(currentValue, timeZone)}
        </p>
      ) : null}
      {siblingValue ? (
        <p>
          {sibling} {formatStopProgressSummaryTimestamp(siblingValue, timeZone)}
        </p>
      ) : null}
    </div>
  );
}
