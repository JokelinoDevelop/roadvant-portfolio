import { Temporal } from "@js-temporal/polyfill";

import type { CustomerLocation } from "../../customers.types";

export type WaitTime = NonNullable<CustomerLocation["waitTimes"]["pickup"]>;

/** Fewer stays than this say too little about a facility to show a figure. */
export const MIN_STAYS_FOR_WAIT_TIME = 3;

/** "2 h 40 min", "45 min". */
function formatDwell(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (hours === 0) {
    return `${rest} min`;
  }

  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** "Usually 2 h 40 min (18 visits)", or null while too few stays are known. */
export function waitTimeLabel(waitTime: WaitTime | null) {
  if (!waitTime || waitTime.visitCount < MIN_STAYS_FOR_WAIT_TIME) {
    return null;
  }

  return `Usually ${formatDwell(waitTime.typicalMinutes)} (${waitTime.visitCount} visits)`;
}

/**
 * Whether a planned appointment window (wall-clock "YYYY-MM-DDTHH:mm" in the
 * stop's zone) is shorter than the facility's typical stay, so the broker can
 * plan around the wait. False when either end is missing.
 */
export function windowShorterThanWait(
  appointment: { start: string; end: string },
  waitTime: WaitTime | null
) {
  if (
    !waitTime ||
    waitTime.visitCount < MIN_STAYS_FOR_WAIT_TIME ||
    !appointment.start ||
    !appointment.end
  ) {
    return false;
  }

  try {
    const windowMinutes = Temporal.PlainDateTime.from(appointment.start)
      .until(Temporal.PlainDateTime.from(appointment.end))
      .total("minutes");

    return windowMinutes > 0 && windowMinutes < waitTime.typicalMinutes;
  } catch {
    // A half-typed time is not a window yet.
    return false;
  }
}
