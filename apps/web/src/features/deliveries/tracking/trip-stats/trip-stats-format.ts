import type { TripSummaryResponseDtoOutput } from "@roadvant/api-client";

import type { DeliveryStop } from "../../deliveries.types";
import { formatStopClock } from "../../stops/stop-clock";

export type TripSummary = TripSummaryResponseDtoOutput;

export type TripStopVisit = TripSummary["stops"][number];

const arrivalTimingLabels: Record<
  NonNullable<TripStopVisit["arrivalTiming"]>,
  string
> = {
  early: "early",
  on_time: "on time",
  late: "late",
};

/** "0 m", "45 m", "3 h 5 m", "52 h": exact enough for trip totals. */
export function formatMinutes(totalMinutes: number) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes} m`;
  }

  return minutes > 0 && hours < 10 ? `${hours} h ${minutes} m` : `${hours} h`;
}

/** The driver's arrival/departure taps for a stop marker's popup, in stop-local time. */
export function stopVisitDetails(visit: TripStopVisit, stop: DeliveryStop) {
  if (!visit.arrivedAt) {
    return ["Not arrived yet"];
  }

  const timing = visit.arrivalTiming
    ? ` (${arrivalTimingLabels[visit.arrivalTiming]})`
    : "";

  return [
    `Arrived ${formatStopClock(visit.arrivedAt, stop)}${timing}`,
    visit.departedAt
      ? `Departed ${formatStopClock(visit.departedAt, stop)}`
      : "Not departed yet",
    ...(visit.dwellMinutes === null
      ? []
      : [`Dwell ${formatMinutes(visit.dwellMinutes)}`]),
  ];
}
