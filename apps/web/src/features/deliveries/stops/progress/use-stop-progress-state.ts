import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { deliveriesQueries } from "../../deliveries.queries";
import type { DeliveryDetail, StopMilestoneKind } from "../../deliveries.types";
import {
  areStopProgressSnapshotsEqual,
  createStopProgressSnapshot,
  getStopProgressAvailability,
} from "./stop-progress-state";

/**
 * Keeps opening values and the user's reviewed snapshot stable while current
 * delivery data continues to update. The query observer tracks refresh failures
 * even when cached detail is still available, so stale reads cannot enable writes.
 * Acknowledging changed stop data updates the review baseline without resetting input.
 */
export function useStopProgressState(
  delivery: DeliveryDetail,
  stopId: string,
  type: StopMilestoneKind
) {
  const currentStop = delivery.stops.find((stop) => stop.id === stopId);
  const canRecord = delivery.allowedActions.includes("record_stop_progress");
  // Preserve the opening stop for display and form defaults after refetches.
  // oxlint-disable-next-line react/hook-use-state -- Fixed for the editor's lifetime.
  const [openingStop] = useState(currentStop);

  const [reviewedSnapshot, setReviewedSnapshot] = useState(() =>
    createStopProgressSnapshot(currentStop, canRecord)
  );

  const detailQuery = useQuery(
    deliveriesQueries.detail(delivery.organizationId, delivery.id)
  );

  const latestSnapshot = createStopProgressSnapshot(currentStop, canRecord);

  const stopChanged = !areStopProgressSnapshotsEqual(
    reviewedSnapshot,
    latestSnapshot
  );

  const needsFreshDetail = detailQuery.isRefetchError;
  const timeZone = currentStop?.timeZone ?? openingStop?.timeZone ?? "";

  const availability = getStopProgressAvailability({
    stop: currentStop,
    type,
    timeZone,
    canRecord,
    needsFreshDetail,
    stopChanged,
  });

  const selectedField = type === "arrival" ? "arrivedAt" : "departedAt";
  const otherField = type === "arrival" ? "departedAt" : "arrivedAt";

  return {
    ...availability,
    openingStop,
    currentStop,
    selectedValue: currentStop?.[selectedField] ?? null,
    openingValue: openingStop?.[selectedField] ?? null,
    siblingValue: (currentStop ?? openingStop)?.[otherField] ?? null,
    timeZone,
    canRecord,
    stopChanged,
    needsFreshDetail,
    isFetching: detailQuery.isFetching,
    reviewCurrentStop: () => setReviewedSnapshot(latestSnapshot),
    retryRefresh: () => detailQuery.refetch(),
  };
}
