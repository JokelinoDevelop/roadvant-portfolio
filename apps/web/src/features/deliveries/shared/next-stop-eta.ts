import type { DeliveryListItem } from "../deliveries.types";
import { formatWindowDuration } from "./delivery-window-state";

/** The next stop's ETA as the API sends it. */
export type NextStopEtaData = NonNullable<
  NonNullable<DeliveryListItem["tracking"]>["eta"]
>;

export type NextStopEtaDisplay = {
  /** "ETA 2:20 PM CST", with the weekday when it is not today in `timeZone`. */
  label: string;
  /** How the ETA sits against the window; null for a stop without one. */
  timing: { label: string; tone: "early" | "on_time" | "late" } | null;
  /** The driver location the ETA was routed from, for a tooltip. */
  basis: string;
};

const MINUTE_MS = 60_000;

/**
 * Wording for a next-stop ETA in `timeZone` (the organization's, so brokers
 * read one clock). Only a known ETA reaches here: the API sends none once
 * the driver's location is too old to trust.
 */
export function describeNextStopEta(
  eta: NextStopEtaData,
  timeZone: string,
  now: number
): NextStopEtaDisplay {
  const at = Date.parse(eta.at);

  return {
    basis: `Based on the driver's location at ${clock(Date.parse(eta.basedOnLocationAt), timeZone)}`,
    label: `ETA ${isSameLocalDay(at, now, timeZone) ? "" : `${weekday(at, timeZone)} `}${clock(at, timeZone, true)}`,
    timing: timingFor(eta.minutesFromWindow),
  };
}

function timingFor(minutesFromWindow: number | null) {
  if (minutesFromWindow === null) {
    return null;
  }

  if (minutesFromWindow > 0) {
    return {
      label: `${formatWindowDuration(minutesFromWindow * MINUTE_MS, "floor")} late`,
      tone: "late",
    } as const;
  }

  if (minutesFromWindow < 0) {
    return {
      label: `${formatWindowDuration(-minutesFromWindow * MINUTE_MS, "floor")} early`,
      tone: "early",
    } as const;
  }

  return { label: "On time", tone: "on_time" } as const;
}

function clock(time: number, timeZone: string, withZone = false) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: withZone ? "short" : undefined,
  }).format(time);
}

function weekday(time: number, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
  }).format(time);
}

function isSameLocalDay(a: number, b: number, timeZone: string) {
  const day = (time: number) =>
    new Intl.DateTimeFormat("en-US", {
      dateStyle: "short",
      timeZone,
    }).format(time);

  return day(a) === day(b);
}
