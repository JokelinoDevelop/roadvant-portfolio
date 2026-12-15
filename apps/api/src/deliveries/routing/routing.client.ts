import { Injectable } from "@nestjs/common";

import { env } from "@/env";

import type { RoutingCoordinates } from "./driving-durations";
import type { DrivingRoute, DrivingRouteOptions } from "./driving-route";
import { openRouteServiceDrivingDurations } from "./openrouteservice-matrix";
import { openRouteServiceDrivingRoute } from "./openrouteservice-route";
import { osrmDrivingRoute } from "./osrm-route";
import { osrmDrivingDurations } from "./osrm-table";
import { RoutingUnavailableError } from "./routing-unavailable.error";

const REQUEST_TIMEOUT_MS = 15_000;
const OPENROUTESERVICE_URL = "https://api.openrouteservice.org/";

/** Driving distances from the configured routing provider. */
@Injectable()
export class RoutingClient {
  isConfigured() {
    return env.ROUTING_PROVIDER !== undefined;
  }

  /**
   * Driving route through `routeKey`'s waypoints in order, with per-leg
   * distances. Returns null when the provider finds no drivable route; throws
   * when it cannot answer, so the caller can retry.
   */
  drivingRoute(
    routeKey: string,
    options: DrivingRouteOptions = {}
  ): Promise<DrivingRoute | null> {
    if (env.ROUTING_PROVIDER === "openrouteservice" && env.ROUTING_API_KEY) {
      return openRouteServiceDrivingRoute(
        env.ROUTING_BASE_URL ?? OPENROUTESERVICE_URL,
        env.ROUTING_API_KEY,
        routeKey,
        options.timeoutMs ?? REQUEST_TIMEOUT_MS,
        options
      );
    }

    if (env.ROUTING_PROVIDER === "osrm" && env.ROUTING_BASE_URL) {
      return osrmDrivingRoute(
        env.ROUTING_BASE_URL,
        routeKey,
        options.timeoutMs ?? REQUEST_TIMEOUT_MS,
        options
      );
    }

    return Promise.reject(new RoutingUnavailableError("not configured", 503));
  }

  /**
   * Drive time in seconds from each origin to `destination`, in one matrix
   * request (null where no route exists). Interactive callers pass a short
   * timeout; throws when the provider cannot answer.
   */
  drivingDurationsTo(
    origins: readonly RoutingCoordinates[],
    destination: RoutingCoordinates,
    timeoutMs: number
  ): Promise<(number | null)[]> {
    if (env.ROUTING_PROVIDER === "openrouteservice" && env.ROUTING_API_KEY) {
      return openRouteServiceDrivingDurations(
        env.ROUTING_BASE_URL ?? OPENROUTESERVICE_URL,
        env.ROUTING_API_KEY,
        origins,
        destination,
        timeoutMs
      );
    }

    if (env.ROUTING_PROVIDER === "osrm" && env.ROUTING_BASE_URL) {
      return osrmDrivingDurations(
        env.ROUTING_BASE_URL,
        origins,
        destination,
        timeoutMs
      );
    }

    return Promise.reject(new RoutingUnavailableError("not configured", 503));
  }
}
