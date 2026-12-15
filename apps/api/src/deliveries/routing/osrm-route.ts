import { z } from "zod";

import { toDrivingRoute } from "./driving-route";
import type { DrivingRoute, DrivingRouteOptions } from "./driving-route";
import { RoutingUnavailableError } from "./routing-unavailable.error";

const routeResponseSchema = z.object({
  code: z.string(),
  routes: z
    .array(
      z.object({
        distance: z.number().nonnegative(),
        duration: z.number().nonnegative(),
        legs: z.array(z.object({ distance: z.number().nonnegative() })),
        geometry: z.string().optional(),
      })
    )
    .optional(),
});

/**
 * Car driving route from an OSRM `route` service, with one leg per stop pair.
 * Returns null when OSRM finds no drivable route; throws when it cannot answer.
 */
export async function osrmDrivingRoute(
  baseUrl: string,
  routeKey: string,
  timeoutMs: number,
  options: DrivingRouteOptions = {}
): Promise<DrivingRoute | null> {
  const url = new URL(`route/v1/driving/${routeKey}`, baseUrl);

  if (options.path) {
    // A simplified overview is plenty for a corridor several km wide.
    url.searchParams.set("overview", "simplified");
    url.searchParams.set("geometries", "polyline");
  } else {
    url.searchParams.set("overview", "false");
  }

  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });

  // OSRM answers an unroutable request with 400 and a NoRoute/NoSegment code.
  const body = routeResponseSchema.safeParse(
    await response.json().catch(() => null)
  );

  if (!body.success) {
    throw new RoutingUnavailableError(
      `HTTP ${response.status}`,
      response.status
    );
  }

  if (body.data.code === "NoRoute" || body.data.code === "NoSegment") {
    return null;
  }

  const [route] = body.data.routes ?? [];

  if (!response.ok || body.data.code !== "Ok" || !route) {
    throw new RoutingUnavailableError(
      `${response.status} ${body.data.code}`,
      response.status
    );
  }

  return toDrivingRoute(
    routeKey,
    route.distance,
    route.duration,
    route.legs.map((leg) => leg.distance),
    response.status,
    options.path ? route.geometry : undefined
  );
}
