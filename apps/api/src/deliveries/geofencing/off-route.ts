import { GEOFENCE_THRESHOLDS } from "@/geofences/geofence.thresholds";

type RoutePoint = {
  capturedAt: Date;
  /** Meters to the leg's route; null without a current route. */
  routeDistanceMeters: number | null;
};

/**
 * Carries the start of the current stretch beyond the route corridor across
 * `points` (accepted points, in capture order). A point back inside, or one
 * without a current route, ends the stretch: no route means no marker, never
 * a stale one.
 */
export function offRouteSinceAfter(
  since: Date | null,
  points: readonly RoutePoint[],
  corridorMeters: number = GEOFENCE_THRESHOLDS.offRouteCorridorMeters
): Date | null {
  let current = since;

  for (const point of points) {
    const outside =
      point.routeDistanceMeters !== null &&
      point.routeDistanceMeters > corridorMeters;

    current = outside ? (current ?? point.capturedAt) : null;
  }

  return current;
}

/**
 * Minutes off route to show, once the stretch has lasted the minimum by the
 * truck's latest position; null otherwise. Measured to the latest position,
 * so a silent phone does not make the number grow.
 */
export function offRouteMinutes(
  since: Date | null,
  lastSignalAt: Date | null,
  minMs: number = GEOFENCE_THRESHOLDS.offRouteMinMs
) {
  if (!(since && lastSignalAt)) {
    return null;
  }

  const offMs = lastSignalAt.getTime() - since.getTime();

  return offMs >= minMs ? Math.floor(offMs / 60_000) : null;
}
