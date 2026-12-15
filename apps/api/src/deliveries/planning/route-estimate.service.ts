import { setTimeout as delay } from "node:timers/promises";

import { Injectable, Logger } from "@nestjs/common";
import { z } from "zod";

import { InjectRedis } from "@/core/redis/redis.provider";
import type { RedisService } from "@/core/redis/redis.provider";
import {
  estimatedDriveSeconds,
  estimatedRoadMeters,
} from "@/deliveries/routing/estimated-drive";
import { routeKey } from "@/deliveries/routing/route-key";
import { RoutingClient } from "@/deliveries/routing/routing.client";

import { DeliveryPlanningRepository } from "./delivery-planning.repository";
import type {
  RouteEstimateQuery,
  RouteEstimateResponseInput,
} from "./dto/route-estimate.dto";

/** The composer is interactive: past this, the estimate stands. */
export const ROUTE_ESTIMATE_TIMEOUT_MS = 2500;

/** Route requests per minute across the app, apart from the queues' own work. */
export const ROUTE_ESTIMATE_BUDGET_PER_MINUTE = 10;

/**
 * Route requests per day across the app, so composing loads never spends the
 * provider quota the queued distance and ETA work relies on.
 */
export const ROUTE_ESTIMATE_BUDGET_PER_DAY = 300;

/** Routed legs are reused this long; roads change slowly. */
export const ROUTE_ESTIMATE_CACHE_SECONDS = 86_400;

type Leg = { distanceMeters: number; durationSeconds: number };

const cachedLegsSchema = z.array(
  z.object({ distanceMeters: z.number(), durationSeconds: z.number() })
);

/**
 * Splits a route's whole drive time across its legs by distance: the
 * provider gives a duration per route, and a leg's share of the road is the
 * best guide to its share of the time.
 */
export function legsFromRoute(
  legDistancesMeters: readonly number[],
  durationSeconds: number
): Leg[] {
  const total = legDistancesMeters.reduce((sum, leg) => sum + leg, 0);

  return legDistancesMeters.map((distanceMeters) => ({
    distanceMeters,
    durationSeconds:
      total === 0 ? 0 : Math.round((durationSeconds * distanceMeters) / total),
  }));
}

/**
 * Distance and drive time for each leg of a route being composed: routed by
 * the provider when one is configured and answers within a short wait and a
 * small app-wide budget, else estimated from PostGIS's straight line (road
 * factor, average truck speed). Never fails because of routing.
 */
@Injectable()
export class RouteEstimateService {
  private readonly logger = new Logger(RouteEstimateService.name);

  constructor(
    private readonly repository: DeliveryPlanningRepository,
    private readonly routing: RoutingClient,
    @InjectRedis() private readonly redis: RedisService
  ) {}

  async estimate(
    query: RouteEstimateQuery
  ): Promise<RouteEstimateResponseInput> {
    const key = routeKey(query.points);
    const routed = key ? await this.routedLegs(key) : null;

    if (routed) {
      return { source: "routed", legs: routed };
    }

    const straightLegs = await this.repository.findStraightLineLegs(
      query.points
    );

    return {
      source: "estimated",
      legs: straightLegs.map((meters) => ({
        distanceMeters: estimatedRoadMeters(meters),
        durationSeconds: estimatedDriveSeconds(meters),
      })),
    };
  }

  private async routedLegs(key: string): Promise<Leg[] | null> {
    if (!this.routing.isConfigured()) {
      return null;
    }

    const cacheKey = `route-estimate:v1:${key}`;

    try {
      const cached = await this.redis.get(cacheKey);

      if (cached !== null) {
        return cachedLegsSchema.parse(JSON.parse(cached));
      }

      if (!(await this.takeBudget())) {
        return null;
      }

      const route = await Promise.race([
        this.routing.drivingRoute(key, {
          timeoutMs: ROUTE_ESTIMATE_TIMEOUT_MS,
        }),
        delay(ROUTE_ESTIMATE_TIMEOUT_MS + 500, null),
      ]);

      if (!route) {
        return null;
      }

      const legs = legsFromRoute(
        route.legDistancesMeters,
        route.durationSeconds
      );

      await this.redis.set(
        cacheKey,
        JSON.stringify(legs),
        "EX",
        ROUTE_ESTIMATE_CACHE_SECONDS
      );

      return legs;
    } catch (error) {
      // The straight-line estimate stands; the next change of stops tries again.
      this.logger.warn(
        `Route estimate unavailable: ${error instanceof Error ? error.message : "unknown error"}`
      );

      return null;
    }
  }

  /** One unit of this minute's and this day's app-wide budget, or false once either is spent. */
  private async takeBudget() {
    const now = Date.now();

    const withinMinute = await this.takeFrom(
      `route-estimate:budget:minute:${Math.floor(now / 60_000)}`,
      ROUTE_ESTIMATE_BUDGET_PER_MINUTE,
      120
    );

    return (
      withinMinute &&
      this.takeFrom(
        `route-estimate:budget:day:${Math.floor(now / 86_400_000)}`,
        ROUTE_ESTIMATE_BUDGET_PER_DAY,
        2 * 86_400
      )
    );
  }

  private async takeFrom(key: string, limit: number, ttlSeconds: number) {
    const used = await this.redis.incr(key);

    if (used === 1) {
      await this.redis.expire(key, ttlSeconds);
    }

    return used <= limit;
  }
}
