import { z } from "zod";

import { toDrivingRoute } from "./driving-route";
import type { DrivingRoute, DrivingRouteOptions } from "./driving-route";
import { RoutingUnavailableError } from "./routing-unavailable.error";

const successSchema = z.object({
  routes: z.array(
    // ORS omits a zero distance or duration, e.g. every stop at the same point.
    z.object({
      summary: z.object({
        distance: z.number().nonnegative().default(0),
        duration: z.number().nonnegative().default(0),
      }),
      segments: z.array(
        z.object({ distance: z.number().nonnegative().default(0) })
      ),
      // Encoded polyline (precision 5), the default geometry format.
      geometry: z.string().optional(),
    })
  ),
});

const errorSchema = z.object({ error: z.object({ code: z.number() }) });

/**
 * Error codes that will not change on retry: 2004 route exceeds the distance
 * limit, 2009 no route between the points, 2010 a point is not near a road.
 */
const UNROUTABLE_CODES = new Set([2004, 2009, 2010]);

/**
 * Heavy-goods-vehicle driving route from OpenRouteService directions, with
 * one segment per stop pair. Returns null when no truck route exists; throws
 * when the service cannot answer (including rate limits), so the caller can
 * retry.
 */
export async function openRouteServiceDrivingRoute(
  baseUrl: string,
  apiKey: string,
  routeKey: string,
  timeoutMs: number,
  options: DrivingRouteOptions = {}
): Promise<DrivingRoute | null> {
  const response = await fetch(new URL("v2/directions/driving-hgv", baseUrl), {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      coordinates: waypoints(routeKey),
      // Segments (one per waypoint pair) are only returned with instructions.
      instructions: true,
      geometry: options.path === true,
      units: "m",
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const body: unknown = await response.json().catch(() => null);

  if (response.ok) {
    const success = successSchema.safeParse(body);
    const [route] = success.success ? success.data.routes : [];

    if (!route) {
      throw new RoutingUnavailableError("unexpected response", response.status);
    }

    return toDrivingRoute(
      routeKey,
      route.summary.distance,
      route.summary.duration,
      route.segments.map((segment) => segment.distance),
      response.status,
      options.path ? route.geometry : undefined
    );
  }

  const failure = errorSchema.safeParse(body);

  if (failure.success && UNROUTABLE_CODES.has(failure.data.error.code)) {
    return null;
  }

  throw new RoutingUnavailableError(
    failure.success
      ? `${response.status} ${failure.data.error.code}`
      : `HTTP ${response.status}`,
    response.status
  );
}

/** `lng,lat;lng,lat` route key as `[[lng, lat], ...]`. */
function waypoints(routeKey: string) {
  return routeKey.split(";").map((waypoint) => waypoint.split(",").map(Number));
}
