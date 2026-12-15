const MINUTE_MS = 60_000;

type AppointmentWindow = {
  appointmentStart: Date | null;
  appointmentEnd: Date | null;
};

/** The next stop's ETA as rows and the detail expose it. */
export type NextStopEta = {
  at: Date;
  /** Capture time of the driver location the ETA was routed from. */
  basedOnLocationAt: Date;
  /**
   * Whole minutes late past the window's end (positive) or early before its
   * start (negative); 0 inside the window; null for a stop without a window.
   */
  minutesFromWindow: number | null;
};

/** Minutes the ETA falls outside the window; see {@link NextStopEta}. */
export function minutesFromWindow(etaAt: Date, window: AppointmentWindow) {
  const { appointmentStart, appointmentEnd } = window;

  if (appointmentEnd && etaAt > appointmentEnd) {
    return minutesBetween(appointmentEnd, etaAt);
  }

  if (appointmentStart && etaAt < appointmentStart) {
    return -minutesBetween(etaAt, appointmentStart);
  }

  return appointmentStart || appointmentEnd ? 0 : null;
}

/** Null whenever the ETA is unknown. */
export function toNextStopEta(
  etaAt: Date | null,
  basedOnLocationAt: Date | null,
  window: AppointmentWindow
): NextStopEta | null {
  if (!(etaAt && basedOnLocationAt)) {
    return null;
  }

  return {
    at: etaAt,
    basedOnLocationAt,
    minutesFromWindow: minutesFromWindow(etaAt, window),
  };
}

function minutesBetween(from: Date, to: Date) {
  return Math.round((to.getTime() - from.getTime()) / MINUTE_MS);
}
