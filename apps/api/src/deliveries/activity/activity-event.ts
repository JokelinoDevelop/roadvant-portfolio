import type {
  DriverRequestAction,
  EmailDispatchStatus,
} from "./activity.schema";

/** Builds a stable event ID for a driver request action. */
export function requestActivityId(
  requestId: string,
  action: DriverRequestAction
) {
  return `request:${requestId}:${action}`;
}

/** Builds a stable event ID for an email dispatch status. */
export function dispatchActivityId(
  dispatchId: string,
  status: EmailDispatchStatus
) {
  return `dispatch:${dispatchId}:${status}`;
}

/** Builds a stable event ID for a milestone history row. */
export function milestoneActivityId(historyId: string) {
  return `milestone:${historyId}`;
}

/** Builds a stable event ID for a confirmed stop visit. */
export function stopVisitActivityId(visitId: string) {
  return `stop-visit:${visitId}`;
}

/** Uses the stop's location name or its one-based position as a label. */
export function stopLabelFor(stop: {
  locationName: string | null;
  position: number;
}) {
  return stop.locationName ?? `Stop ${stop.position + 1}`;
}
