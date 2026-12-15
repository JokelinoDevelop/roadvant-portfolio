import type { Random } from "./random";

export type Position = { latitude: number; longitude: number };

const EARTH_RADIUS_METERS = 6_371_000;

/** Roads run about a fifth longer than the straight line between two places. */
export const ROAD_FACTOR = 1.2;

/** Share of a leg the road bows away from the straight line at its middle. */
const ROAD_BEND = 0.05;

/** How much the pace changes from one minute to the next, either way. */
const PACE_VARIATION = 0.12;

/** About a GPS fix's wander around the true position, in degrees (~20 m). */
const GPS_WANDER_DEGREES = 0.0002;

function radians(degrees: number) {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance between two positions. */
export function distanceMeters(from: Position, to: Position): number {
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);

  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(from.latitude)) *
      Math.cos(radians(to.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(haversine)));
}

/** The road distance of a leg, estimated from the straight line. */
export function roadMeters(from: Position, to: Position): number {
  return distanceMeters(from, to) * ROAD_FACTOR;
}

export function milesPerHourToMetersPerMinute(milesPerHour: number) {
  return (milesPerHour * 1609.344) / 60;
}

/** How long a leg takes at an average speed, in minutes. */
export function legMinutes(
  from: Position,
  to: Position,
  milesPerHour: number
): number {
  return roadMeters(from, to) / milesPerHourToMetersPerMinute(milesPerHour);
}

/**
 * Where a truck is after `progress` (0–1) of the road from `from` to `to`:
 * along the straight line, bowed to one side by `bend` (-1 to 1) so the trail
 * looks like a road. The bow vanishes at both ends, so the truck reaches the
 * stop exactly.
 */
export function positionAlongLane(
  from: Position,
  to: Position,
  progress: number,
  bend: number
): Position {
  const covered = Math.min(1, Math.max(0, progress));
  const north = to.latitude - from.latitude;
  const eastScale = Math.cos(radians(from.latitude));
  const east = (to.longitude - from.longitude) * eastScale;
  const length = Math.hypot(north, east);

  if (length === 0) {
    return { ...from };
  }

  const offset = length * ROAD_BEND * bend * Math.sin(Math.PI * covered);
  // Unit vector to the left of the direction of travel.
  const leftNorth = east / length;
  const leftEast = -north / length;

  return {
    latitude: from.latitude + north * covered + leftNorth * offset,
    longitude:
      from.longitude + (east * covered + leftEast * offset) / eastScale,
  };
}

/** Metres covered in one minute at an average speed, varied a little each minute. */
export function minuteOfDriving(milesPerHour: number, random: Random): number {
  const pace = 1 + random.between(-PACE_VARIATION, PACE_VARIATION);

  return milesPerHourToMetersPerMinute(milesPerHour) * pace;
}

/** A GPS fix near the true position, as a phone reports it. */
export function gpsFix(position: Position, random: Random): Position {
  return {
    latitude:
      position.latitude +
      random.between(-GPS_WANDER_DEGREES, GPS_WANDER_DEGREES),
    longitude:
      position.longitude +
      random.between(-GPS_WANDER_DEGREES, GPS_WANDER_DEGREES),
  };
}

/**
 * Where a truck with no known position starts its drive to the first pickup:
 * `meters` back from the pickup, on the far side from the drop-off, so the
 * empty leg leads into the lane instead of crossing it.
 */
export function approachStart(
  pickup: Position,
  dropoff: Position | null,
  meters: number
): Position {
  const eastScale = Math.cos(radians(pickup.latitude));
  let north = -1;
  let east = 0;

  if (dropoff) {
    north = pickup.latitude - dropoff.latitude;
    east = (pickup.longitude - dropoff.longitude) * eastScale;
  }

  const length = Math.hypot(north, east) || 1;
  const degrees = meters / ROAD_FACTOR / 111_320;

  return {
    latitude: pickup.latitude + (north / length) * degrees,
    longitude: pickup.longitude + ((east / length) * degrees) / eastScale,
  };
}
