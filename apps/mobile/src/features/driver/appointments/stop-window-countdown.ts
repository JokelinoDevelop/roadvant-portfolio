import type { DriverAppointmentInput } from "./format-driver-appointment";
import { differingZone } from "./format-relative-appointment";

export type StopWindowCountdown = {
  /** What the countdown measures. */
  label: "Window opens in" | "Window closes in" | "Late by";
  minutes: number;
  /** The appointment instant being counted toward or from. */
  at: Date;
};

const MINUTE_MS = 60_000;

/**
 * Countdown to a stop's appointment window: to its opening, then to its close,
 * then time past it. Null when the stop has no appointment.
 */
export function stopWindowCountdown(
  appointment: DriverAppointmentInput,
  now: Date
): StopWindowCountdown | null {
  const start = parseInstant(appointment.appointmentStart);
  const end = parseInstant(appointment.appointmentEnd);

  if (start && now < start) {
    return {
      label: "Window opens in",
      minutes: minutesBetween(now, start),
      at: start,
    };
  }

  if (end && now < end) {
    return {
      label: "Window closes in",
      minutes: minutesBetween(now, end),
      at: end,
    };
  }

  const missed = end ?? start;

  if (!missed) {
    return null;
  }

  return { label: "Late by", minutes: minutesBetween(missed, now), at: missed };
}

/** "42 min", "3 h 5 min" or "2 d 4 h": compact enough for a countdown figure. */
export function formatCountdownMinutes(minutes: number) {
  if (minutes < 60) {
    return { value: String(minutes), unit: "min" };
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 48) {
    const rest = minutes % 60;

    return { value: `${hours} h`, unit: rest ? `${rest} min` : "" };
  }

  return { value: `${Math.floor(hours / 24)} d`, unit: `${hours % 24} h` };
}

function parseInstant(value: string | null) {
  if (!value) {
    return null;
  }

  const instant = new Date(value);

  return Number.isNaN(instant.getTime()) ? null : instant;
}

/** Rounds up while counting down, so "0 min" never shows before the moment arrives. */
function minutesBetween(from: Date, to: Date) {
  return Math.ceil((to.getTime() - from.getTime()) / MINUTE_MS);
}

/** "9:14 AM CST" in the stop's own zone; null when the zone or instant is invalid. */
export function formatStopTime(at: Date, timeZone: string) {
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
      timeZoneName: "short",
    }).format(at);
  } catch {
    return null;
  }
}

/**
 * "9:14 AM" on the stop's own clock, with its zone ("9:14 AM CST") when the
 * phone keeps a different one; null when the zone or instant is invalid.
 */
export function formatStopClock(
  at: Date,
  timeZone: string,
  deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
) {
  try {
    const clock = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    }).format(at);

    const zone = differingZone(at, timeZone, deviceTimeZone);

    return zone ? `${clock} ${zone}` : clock;
  } catch {
    return null;
  }
}
