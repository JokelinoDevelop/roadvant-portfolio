type RoutableStop = { latitude: number | null; longitude: number | null };

/**
 * Identifies the exact stop sequence a distance was computed for: ordered
 * coordinates rounded to about a metre. Null when any stop cannot be placed,
 * because a distance that skips a stop would be wrong.
 */
export function routeKey(stops: RoutableStop[]) {
  if (stops.length < 2) {
    return null;
  }

  const points: string[] = [];

  for (const { latitude, longitude } of stops) {
    if (latitude === null || longitude === null) {
      return null;
    }

    points.push(`${longitude.toFixed(5)},${latitude.toFixed(5)}`);
  }

  return points.join(";");
}

/**
 * Each stop's driving distance from the previous stop, aligned with `stops`:
 * null for the first stop, and for every stop while the stored route does not
 * describe the current stops.
 */
export function currentLegDistances(
  delivery: {
    drivingLegDistancesMeters: number[] | null;
    drivingDistanceRouteKey: string | null;
  },
  stops: RoutableStop[]
): (number | null)[] {
  const key = routeKey(stops);

  const legs =
    key !== null && key === delivery.drivingDistanceRouteKey
      ? delivery.drivingLegDistancesMeters
      : null;

  return stops.map((_, index) =>
    index === 0 ? null : (legs?.[index - 1] ?? null)
  );
}

/** The stored distance, but only while it still describes the current stops. */
export function currentDrivingDistance(
  delivery: {
    drivingDistanceMeters: number | null;
    drivingDistanceRouteKey: string | null;
  },
  stops: RoutableStop[]
) {
  const key = routeKey(stops);

  return key !== null && key === delivery.drivingDistanceRouteKey
    ? delivery.drivingDistanceMeters
    : null;
}

/** The stored drive time, but only while it still describes the current stops. */
export function currentDrivingDuration(
  delivery: {
    drivingDurationSeconds: number | null;
    drivingDistanceRouteKey: string | null;
  },
  stops: RoutableStop[]
) {
  const key = routeKey(stops);

  return key !== null && key === delivery.drivingDistanceRouteKey
    ? delivery.drivingDurationSeconds
    : null;
}
