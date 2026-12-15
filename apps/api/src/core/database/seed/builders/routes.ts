import type { DeliveryInsert } from "@/core/database/schemas";
import type { SeedScenario } from "@/core/database/seed/scenarios";
import { routeKey } from "@/deliveries/routing/route-key";

import { stopFacility } from "./stops";

const EARTH_RADIUS_METERS = 6_371_000;

/** Roads run longer than the great circle; a typical interstate detour factor. */
export const ROAD_FACTOR = 1.2;

/** A loaded truck's average highway pace, about 55 mph, for fixture drive times. */
export const SEED_TRUCK_SPEED_MPS = 24.6;

function radians(degrees: number) {
  return (degrees * Math.PI) / 180;
}

export function greatCircleMeters(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number }
) {
  const dLat = radians(to.latitude - from.latitude);
  const dLon = radians(to.longitude - from.longitude);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(from.latitude)) *
      Math.cos(radians(to.latitude)) *
      Math.sin(dLon / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Fixture drive time between two places: the road distance at highway pace. */
export function driveHours(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number }
) {
  return (
    (greatCircleMeters(from, to) * ROAD_FACTOR) / SEED_TRUCK_SPEED_MPS / 3600
  );
}

/**
 * Fixture driving distances for a seeded route, standing in for the routing
 * service that local development usually runs without. Stored with the route
 * key of the seeded stops, so reads treat them as current. Routes with a stop
 * the geocoder could not place get none, as in production.
 */
export function seedRouteColumns(
  scenario: SeedScenario
): Pick<
  DeliveryInsert,
  | "drivingDistanceMeters"
  | "drivingLegDistancesMeters"
  | "drivingDurationSeconds"
  | "drivingDistanceRouteKey"
> {
  const points = scenario.stops.map((stop, position) => {
    const facility = stopFacility(stop, position);

    return stop.minimal
      ? { latitude: null, longitude: null }
      : { latitude: facility.latitude, longitude: facility.longitude };
  });

  const key = routeKey(points);

  if (key === null) {
    return {};
  }

  const placed = points.flatMap(({ latitude, longitude }) =>
    latitude === null || longitude === null ? [] : [{ latitude, longitude }]
  );

  const legs = placed
    .slice(1)
    .map((point, index) =>
      Math.round(greatCircleMeters(placed[index] ?? point, point) * ROAD_FACTOR)
    );

  return {
    drivingDistanceMeters: legs.reduce((total, leg) => total + leg, 0),
    drivingLegDistancesMeters: legs,
    drivingDurationSeconds: Math.round(
      legs.reduce((total, leg) => total + leg, 0) / SEED_TRUCK_SPEED_MPS
    ),
    drivingDistanceRouteKey: key,
  };
}
