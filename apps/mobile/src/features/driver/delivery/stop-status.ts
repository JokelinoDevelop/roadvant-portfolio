import type { DriverAppointmentInput } from "../appointments/format-driver-appointment";
import {
  formatCountdownMinutes,
  formatStopClock,
  stopWindowCountdown,
} from "../appointments/stop-window-countdown";

export type StopStatus = {
  /** "Window opens in", "On site", … */
  label: string;
  /** The figure the driver glances at, "10 h 55 min". */
  figure: string;
  /** Context after the figure, "since 4:55 PM"; null when there is none. */
  detail: string | null;
  tone: "neutral" | "warning" | "live";
};

const MINUTE_MS = 60_000;

/**
 * The one line the delivery sheet shows under the stop name. Heading to the
 * stop it counts toward the appointment window; once the driver has arrived
 * it counts time on site instead, which is what detention is measured from.
 */
export function stopStatus(
  stop: DriverAppointmentInput & {
    arrivedAt: string | null;
    departedAt?: string | null;
    arrivalSource?: "driver" | "broker" | "detected" | null;
  },
  now: Date,
  deviceTimeZone?: string
): StopStatus | null {
  if (stop.arrivedAt && !stop.departedAt) {
    const arrivedAt = new Date(stop.arrivedAt);

    const minutes = Math.max(
      0,
      Math.floor((now.getTime() - arrivedAt.getTime()) / MINUTE_MS)
    );

    const since = formatStopClock(arrivedAt, stop.timeZone, deviceTimeZone);

    return {
      label: "On site",
      figure: figureText(minutes),
      // A detected arrival tells the driver the app already recorded it.
      detail: since ? sinceDetail(since, stop.arrivalSource) : null,
      tone: "live",
    };
  }

  const countdown = stopWindowCountdown(stop, now);

  if (!countdown) {
    return null;
  }

  return {
    label: countdown.label,
    figure: figureText(countdown.minutes),
    detail: null,
    tone: countdown.label === "Late by" ? "warning" : "neutral",
  };
}

function sinceDetail(
  since: string,
  source: "driver" | "broker" | "detected" | null | undefined
) {
  return source === "detected"
    ? `since ${since} · recorded automatically`
    : `since ${since}`;
}

function figureText(minutes: number) {
  const { value, unit } = formatCountdownMinutes(minutes);

  return unit ? `${value} ${unit}` : value;
}
