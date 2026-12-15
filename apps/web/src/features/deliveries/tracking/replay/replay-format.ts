import { formatPreciseTimeInZone } from "@/lib/date-formatting";

const MPH_PER_METER_PER_SECOND = 2.236936;

/** Seconds show the marker moving between samples, in the organization's zone. */
export function formatReplayTime(timeMs: number, timeZone: string) {
  return formatPreciseTimeInZone(timeMs, timeZone);
}

/** Whole miles per hour; null while the marker is between two recordings. */
export function formatReplaySpeed(speedMps: number | null) {
  return speedMps === null
    ? null
    : `${Math.round(speedMps * MPH_PER_METER_PER_SECOND)} mph`;
}
