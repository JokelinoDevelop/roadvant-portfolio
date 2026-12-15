import type { ProgressStage } from "@/components/app/progress-track";

import type { DeliveryListItem } from "../deliveries.types";

/**
 * Where a load stands, in the one set of words the board, the map and the
 * load's own page all use. A load still being planned is an ordinary load
 * that has no driver yet, so "draft" is never shown.
 */
export const loadStatuses = [
  "needs_stops",
  "unassigned",
  "waiting_for_driver",
  "assigned",
  "at_pickup",
  "in_transit",
  "at_dropoff",
  "delivered",
  "cancelled",
] as const;

export type LoadStatus = (typeof loadStatuses)[number];

export const loadStatusLabels: Record<LoadStatus, string> = {
  assigned: "Assigned",
  at_dropoff: "At drop-off",
  at_pickup: "At pickup",
  cancelled: "Cancelled",
  delivered: "Delivered",
  in_transit: "In transit",
  needs_stops: "Needs stops",
  unassigned: "Unassigned",
  waiting_for_driver: "Waiting for driver",
};

export type LoadStatusFields = {
  status: DeliveryListItem["status"];
  stopProgress: { total: number; completed: number };
  nextStop: {
    type: "pickup" | "dropoff";
    arrivedAt: string | null;
    departedAt: string | null;
  } | null;
  currentRequest: { state: string; expired: boolean } | null;
};

export function loadStatus({
  status,
  stopProgress,
  nextStop,
  currentRequest,
}: LoadStatusFields): LoadStatus {
  if (status === "cancelled") {
    return "cancelled";
  }

  if (status === "completed") {
    return "delivered";
  }

  if (status === "active") {
    if (
      nextStop &&
      nextStop.arrivedAt !== null &&
      nextStop.departedAt === null
    ) {
      return nextStop.type === "pickup" ? "at_pickup" : "at_dropoff";
    }

    return stopProgress.completed === 0 ? "assigned" : "in_transit";
  }

  if (stopProgress.total === 0) {
    return "needs_stops";
  }

  // An expired request can no longer be accepted: nobody is being waited for.
  return currentRequest?.state === "pending" && !currentRequest.expired
    ? "waiting_for_driver"
    : "unassigned";
}

const stages: Record<LoadStatus, ProgressStage | null> = {
  assigned: "dispatched",
  at_dropoff: "in_transit",
  at_pickup: "at_pickup",
  cancelled: null,
  delivered: "delivered",
  in_transit: "in_transit",
  needs_stops: "booked",
  unassigned: "booked",
  waiting_for_driver: "booked",
};

/**
 * The status on the five-step track, by the same rules as the board
 * summary's stage counts. A cancelled load has no step.
 */
export function loadStatusStage(status: LoadStatus): ProgressStage | null {
  return stages[status];
}
