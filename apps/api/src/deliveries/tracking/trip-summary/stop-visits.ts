export type StopVisitInput = {
  appointmentStart: Date | null;
  appointmentEnd: Date | null;
  arrivedAt: Date | null;
  departedAt: Date | null;
};

export type ArrivalTiming = "early" | "on_time" | "late";

/**
 * Whole minutes between the driver's arrival and departure taps; null until
 * both exist.
 */
export function dwellMinutes({ arrivedAt, departedAt }: StopVisitInput) {
  if (!(arrivedAt && departedAt)) {
    return null;
  }

  return Math.round((departedAt.getTime() - arrivedAt.getTime()) / 60_000);
}

/**
 * The arrival against the stop's appointment window, as the broker's stop
 * timing shows it: early before the start, late after the end, otherwise on
 * time. Null without an arrival or without any window bound.
 */
export function arrivalTiming({
  appointmentStart,
  appointmentEnd,
  arrivedAt,
}: StopVisitInput): ArrivalTiming | null {
  if (!arrivedAt || (appointmentStart === null && appointmentEnd === null)) {
    return null;
  }

  if (appointmentStart && arrivedAt < appointmentStart) {
    return "early";
  }

  if (appointmentEnd && arrivedAt > appointmentEnd) {
    return "late";
  }

  return "on_time";
}
