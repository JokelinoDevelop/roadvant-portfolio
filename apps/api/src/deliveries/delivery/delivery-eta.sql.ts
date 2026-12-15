import { sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";

import { deliveryTrackingSessions } from "@/core/database/schemas";

import { ATTENTION_THRESHOLDS } from "./delivery-attention.thresholds";

/** The open tracking session's stored route and visit check, as columns or lateral fields. */
export type RouteColumns = {
  remainingStopId: SQLWrapper;
  remainingStopLatitude: SQLWrapper;
  remainingStopLongitude: SQLWrapper;
  remainingPointAt: SQLWrapper;
  remainingDistanceMeters: SQLWrapper;
  remainingDurationSeconds: SQLWrapper;
  unmarkedVisitStopId: SQLWrapper;
  unmarkedVisitPointAt: SQLWrapper;
};

/** The next stop's id, arrival and location, as columns, lateral fields or parameters. */
export type NextStopColumns = {
  id: SQLWrapper;
  arrivedAt: SQLWrapper;
  latitude: SQLWrapper;
  longitude: SQLWrapper;
};

/** The current leg's route corridor and the truck's stretch beyond it. */
export type CorridorColumns = {
  routePathStopId: SQLWrapper;
  routeOffSince: SQLWrapper;
};

/**
 * When the truck left the route to the next stop (see `geofencing`); null
 * while on route, without a route for the current next stop, or once it
 * arrived. Never a stale marker.
 */
export function currentRouteOffSince(
  corridor: CorridorColumns,
  nextStop: Pick<NextStopColumns, "id" | "arrivedAt">
) {
  return sql<Date | null>`CASE WHEN ${corridor.routePathStopId} = ${nextStop.id}
    AND ${nextStop.arrivedAt} IS NULL THEN ${corridor.routeOffSince} END`.mapWith(
    deliveryTrackingSessions.routeOffSince
  );
}

/** A driver location young enough to trust. */
function isRecentPoint(pointAt: SQLWrapper) {
  return sql`${pointAt} >= now() - make_interval(secs => ${ATTENTION_THRESHOLDS.locationQuietMs / 1000})`;
}

/**
 * The stored route describes the current next stop at its current location,
 * the driver has not reached it, and the route starts from a point recent
 * enough to trust. Otherwise there is no distance or ETA, never a stale one.
 */
function routeIsCurrent(route: RouteColumns, nextStop: NextStopColumns) {
  return sql`(${route.remainingStopId} = ${nextStop.id}
    AND ${route.remainingStopLatitude} = ${nextStop.latitude}
    AND ${route.remainingStopLongitude} = ${nextStop.longitude}
    AND ${nextStop.arrivedAt} IS NULL
    AND ${isRecentPoint(route.remainingPointAt)})`;
}

/** The driving distance to the next stop while the route is current; null otherwise. */
export function routedDistanceMeters(
  route: RouteColumns,
  nextStop: NextStopColumns
) {
  return sql<number | null>`CASE WHEN ${routeIsCurrent(route, nextStop)}
    THEN ${route.remainingDistanceMeters} END`.mapWith(
    deliveryTrackingSessions.remainingDistanceMeters
  );
}

/** The drive time to the next stop while the route is current; null otherwise. */
export function routedDurationSeconds(
  route: RouteColumns,
  nextStop: NextStopColumns
) {
  return sql<number | null>`CASE WHEN ${routeIsCurrent(route, nextStop)}
    THEN ${route.remainingDurationSeconds} END`.mapWith(
    deliveryTrackingSessions.remainingDurationSeconds
  );
}

/**
 * The next stop's ETA: the routed point's time plus the drive, never earlier
 * than now (a driver who has not arrived cannot arrive in the past, and a past
 * ETA would read "on time" beside a `late` window); null when unknown.
 */
export function projectedEtaAt(route: RouteColumns, nextStop: NextStopColumns) {
  return sql<Date | null>`CASE WHEN ${routeIsCurrent(route, nextStop)}
    THEN greatest(${route.remainingPointAt} + make_interval(secs => ${route.remainingDurationSeconds}), now()) END`.mapWith(
    deliveryTrackingSessions.remainingPointAt
  );
}

/** The location the ETA was routed from, while the ETA is known. */
export function etaBasedOnAt(route: RouteColumns, nextStop: NextStopColumns) {
  return sql<Date | null>`CASE WHEN ${routeIsCurrent(route, nextStop)}
    THEN ${route.remainingPointAt} END`.mapWith(
    deliveryTrackingSessions.remainingPointAt
  );
}

/**
 * The driver dwelt at the next stop, has driven on, and never tapped arrival,
 * judged from a recent point. Independent of routing. A hint only: it
 * changes no state and is not an attention reason.
 */
export function progressMayBeStale(
  route: RouteColumns,
  nextStop: NextStopColumns
): SQL<boolean> {
  return sql<boolean>`coalesce(
    ${route.unmarkedVisitStopId} = ${nextStop.id}
    AND ${nextStop.arrivedAt} IS NULL
    AND ${isRecentPoint(route.unmarkedVisitPointAt)}
    , false)`.mapWith(Boolean);
}
