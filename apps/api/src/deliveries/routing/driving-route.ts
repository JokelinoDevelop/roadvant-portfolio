import { RoutingUnavailableError } from "./routing-unavailable.error";

/** A driving route through a route key's waypoints, in whole metres and seconds. */
export type DrivingRoute = {
  distanceMeters: number;
  /** Provider's estimate of the whole drive, without traffic. */
  durationSeconds: number;
  /** One per consecutive waypoint pair, in order. */
  legDistancesMeters: number[];
  /**
   * The road taken, as an encoded polyline (precision 5), when the caller
   * asked for it. PostGIS decodes it; nothing here reads the shape.
   */
  encodedPath?: string;
};

export type DrivingRouteOptions = {
  /** Also return the road taken (`encodedPath`). */
  path?: boolean;
  /** Interactive callers wait less than the queues' default. */
  timeoutMs?: number;
};

/**
 * Rounds a provider's answer and checks it has one leg per waypoint pair; a
 * provider answering with the wrong shape is treated as unavailable.
 */
export function toDrivingRoute(
  routeKey: string,
  distanceMeters: number,
  durationSeconds: number,
  legDistancesMeters: number[],
  status: number,
  encodedPath?: string
): DrivingRoute {
  const expectedLegs = routeKey.split(";").length - 1;

  if (legDistancesMeters.length !== expectedLegs) {
    throw new RoutingUnavailableError(
      `expected ${expectedLegs} legs, got ${legDistancesMeters.length}`,
      status
    );
  }

  const route: DrivingRoute = {
    distanceMeters: Math.round(distanceMeters),
    durationSeconds: Math.round(durationSeconds),
    legDistancesMeters: legDistancesMeters.map((leg) => Math.round(leg)),
  };

  if (encodedPath !== undefined) {
    route.encodedPath = encodedPath;
  }

  return route;
}
