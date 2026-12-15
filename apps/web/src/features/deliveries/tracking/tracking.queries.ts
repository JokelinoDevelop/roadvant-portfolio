import { StopVisits, TrackingHistory, TripSummary } from "@roadvant/api-client";
import type { TrackingHistoryControllerListPointsData } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

import { deliveriesKeys } from "../deliveries.queries";
import { mergeTrackingPages } from "./tracking-paths";
import type { TrackingPoint } from "./tracking-paths";

const STALE_MS = 60 * 1000;

/**
 * Phones save about one location a minute, so an active delivery refreshes at
 * that pace. TanStack Query pauses interval refetches while the tab is hidden.
 */
export const LIVE_REFRESH_MS = 60 * 1000;

/** `null` selects the delivery's full history across all sessions. */
type SessionFilter = string | null;

export const trackingKeys = {
  all: [...deliveriesKeys.all, "tracking"] as const,

  organization: (organizationId: string) =>
    [...trackingKeys.all, organizationId] as const,

  delivery: (organizationId: string, deliveryId: string) =>
    [...trackingKeys.organization(organizationId), deliveryId] as const,

  sessions: (organizationId: string, deliveryId: string) =>
    [...trackingKeys.delivery(organizationId, deliveryId), "sessions"] as const,

  points: (
    organizationId: string,
    deliveryId: string,
    sessionId: SessionFilter
  ) =>
    [
      ...trackingKeys.delivery(organizationId, deliveryId),
      "points",
      sessionId ?? "all",
    ] as const,

  tripSummary: (organizationId: string, deliveryId: string) =>
    [
      ...trackingKeys.delivery(organizationId, deliveryId),
      "trip-summary",
    ] as const,

  stopVisits: (organizationId: string, deliveryId: string) =>
    [
      ...trackingKeys.delivery(organizationId, deliveryId),
      "stop-visits",
    ] as const,
};

/**
 * Guards against a cursor that never ends (500 points a page, so 100,000
 * points): far beyond one delivery, and better reported than looped on.
 */
const MAX_POINT_PAGES = 200;

/**
 * Follows the keyset cursor from the first page to the end of the stored
 * history. Replay needs every point, so one query owns the whole pass; a
 * failed page fails the pass and a retry restarts from the first page, which
 * also picks up points uploaded late with earlier capture times.
 */
async function fetchAllPoints(
  deliveryId: string,
  sessionId: SessionFilter,
  signal: AbortSignal
) {
  const pages: TrackingPoint[][] = [];
  let cursor: string | null = null;

  do {
    if (pages.length === MAX_POINT_PAGES) {
      throw new Error("Tracking history has more pages than expected");
    }

    const query: NonNullable<TrackingHistoryControllerListPointsData["query"]> =
      {};

    if (sessionId) {
      query.sessionId = sessionId;
    }

    if (cursor) {
      query.cursor = cursor;
    }

    // Each page depends on the previous page's cursor.
    // oxlint-disable-next-line no-await-in-loop
    const { data } = await TrackingHistory.listPoints({
      path: { deliveryId },
      query,
      signal,
      throwOnError: true,
    });

    pages.push(data.data);
    cursor = data.nextCursor;
  } while (cursor);

  return mergeTrackingPages(pages);
}

export const trackingQueries = {
  sessions: (organizationId: string, deliveryId: string, isLive = false) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await TrackingHistory.listSessions({
          path: { deliveryId },
          throwOnError: true,
        });

        return data;
      },
      queryKey: trackingKeys.sessions(organizationId, deliveryId),
      refetchInterval: isLive ? LIVE_REFRESH_MS : false,
      staleTime: STALE_MS,
    }),

  /** Every recorded point, optionally of one session, in capture order. */
  points: (
    organizationId: string,
    deliveryId: string,
    sessionId: SessionFilter,
    isLive = false
  ) =>
    queryOptions({
      queryFn: ({ signal }) => fetchAllPoints(deliveryId, sessionId, signal),
      queryKey: trackingKeys.points(organizationId, deliveryId, sessionId),
      refetchInterval: isLive ? LIVE_REFRESH_MS : false,
      staleTime: STALE_MS,
    }),

  /** Distance, time split and stop visits; for an active delivery, up to now. */
  tripSummary: (organizationId: string, deliveryId: string, isLive = false) =>
    queryOptions({
      queryFn: async ({ signal }) => {
        const { data } = await TripSummary.get({
          path: { deliveryId },
          signal,
          throwOnError: true,
        });

        return data;
      },
      queryKey: trackingKeys.tripSummary(organizationId, deliveryId),
      refetchInterval: isLive ? LIVE_REFRESH_MS : false,
      staleTime: STALE_MS,
    }),

  /** Visits the geofence engine detected from the driver's location, oldest first. */
  stopVisits: (organizationId: string, deliveryId: string, isLive = false) =>
    queryOptions({
      queryFn: async ({ signal }) => {
        const { data } = await StopVisits.list({
          path: { deliveryId },
          signal,
          throwOnError: true,
        });

        return data.data;
      },
      queryKey: trackingKeys.stopVisits(organizationId, deliveryId),
      refetchInterval: isLive ? LIVE_REFRESH_MS : false,
      staleTime: STALE_MS,
    }),
};
