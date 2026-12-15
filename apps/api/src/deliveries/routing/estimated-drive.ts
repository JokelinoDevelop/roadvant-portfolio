/**
 * Drive times estimated from a straight-line distance, where no routing
 * provider answers. Shared by the drivers ranking and the composer's legs,
 * so both show the same estimate for the same distance.
 */

/** Roads are longer than the straight line between two places. */
export const ROAD_DISTANCE_FACTOR = 1.3;

/** Average truck speed for an estimated drive, all road types together. */
export const ESTIMATED_SPEED_KMH = 80;

const METERS_PER_SECOND = (ESTIMATED_SPEED_KMH * 1000) / 3600;

/** Drive time estimated from the straight-line distance, in whole seconds. */
export function estimatedDriveSeconds(distanceMeters: number) {
  return Math.round(
    (distanceMeters * ROAD_DISTANCE_FACTOR) / METERS_PER_SECOND
  );
}

/** Road distance estimated from the straight-line distance, in whole metres. */
export function estimatedRoadMeters(distanceMeters: number) {
  return Math.round(distanceMeters * ROAD_DISTANCE_FACTOR);
}
