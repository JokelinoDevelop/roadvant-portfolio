/** A point the routing provider drives from or to. */
export type RoutingCoordinates = { latitude: number; longitude: number };

/** `lng,lat` as the providers expect it, rounded to about a metre. */
export function lngLat({ latitude, longitude }: RoutingCoordinates) {
  return [Number(longitude.toFixed(5)), Number(latitude.toFixed(5))] as const;
}

/**
 * One whole-second drive time per origin, null where the provider found no
 * route; anything else is an unusable answer.
 */
export function toDrivingDurations(
  durations: readonly (number | null)[],
  expected: number
) {
  if (durations.length !== expected) {
    return null;
  }

  return durations.map((seconds) =>
    seconds === null ? null : Math.round(seconds)
  );
}
