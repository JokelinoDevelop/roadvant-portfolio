import { useQuery } from "@tanstack/react-query";

import type { TrackingPoint } from "./tracking-paths";
import { trackingQueries } from "./tracking.queries";

const NO_POINTS: TrackingPoint[] = [];

/**
 * Loads a delivery's complete recorded history (every cursor page). A failed
 * refresh keeps the points loaded earlier and says so.
 */
export function useTrackingPoints(
  organizationId: string,
  deliveryId: string,
  sessionId: string | null,
  isLive: boolean
) {
  const query = useQuery(
    trackingQueries.points(organizationId, deliveryId, sessionId, isLive)
  );

  return {
    points: query.data ?? NO_POINTS,
    error: query.error,
    loadState: trackingLoadState(query.data !== undefined, query.isError),
    isFetching: query.isFetching,
    /** Restarts from the first page so late uploads of older points appear. */
    refresh: () => query.refetch(),
  };
}

export type TrackingLoadState =
  | "loading"
  | "complete"
  | "failed-initially"
  | "refresh-failed";

function trackingLoadState(
  hasPoints: boolean,
  isError: boolean
): TrackingLoadState {
  if (!hasPoints) {
    return isError ? "failed-initially" : "loading";
  }

  // On a failed refetch TanStack keeps the previous data, so the earlier
  // result is still shown.
  return isError ? "refresh-failed" : "complete";
}
