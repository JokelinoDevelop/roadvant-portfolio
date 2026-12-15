import { GEOFENCE_THRESHOLDS } from "./geofence.thresholds";

/**
 * Whether an arrival tapped `distanceMeters` from a stop's arrival area was
 * far from it: farther than `arrivalTapFarRadiusFactor` times the radius
 * (the default radius for an outline) or `arrivalTapFarMinMeters`, whichever
 * is larger. A flag for the broker, never a reason to refuse the tap.
 */
export function isArrivalTapFar(
  distanceMeters: number,
  radiusMeters: number | null
) {
  const radius = radiusMeters ?? GEOFENCE_THRESHOLDS.defaultRadiusMeters;

  return (
    distanceMeters >
    Math.max(
      GEOFENCE_THRESHOLDS.arrivalTapFarRadiusFactor * radius,
      GEOFENCE_THRESHOLDS.arrivalTapFarMinMeters
    )
  );
}
