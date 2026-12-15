import { setTimeout as delay } from "node:timers/promises";

import { Injectable, Logger } from "@nestjs/common";

import { InjectRedis } from "@/core/redis/redis.provider";
import type { RedisService } from "@/core/redis/redis.provider";
import type { RoutingCoordinates } from "@/deliveries/routing/driving-durations";
import { RoutingClient } from "@/deliveries/routing/routing.client";

/** How many of the best-ranked drivers get a routed drive time. */
export const ROUTED_CANDIDATES = 5;

/** The picker is interactive: past this, the estimates stand. */
export const CANDIDATE_ROUTING_TIMEOUT_MS = 2500;

/** The whole lookup, cache included, so a Redis outage cannot hold the picker. */
export const CANDIDATE_LOOKUP_DEADLINE_MS = 3000;

/**
 * Matrix requests per minute across the app, apart from the queues' own
 * spacing, so opening pickers can never exhaust the provider's quota.
 */
export const CANDIDATE_ROUTING_BUDGET_PER_MINUTE = 10;

/**
 * Matrix requests per day across the app, within OpenRouteService's free
 * matrix quota (500 a day), so pickers never spend the quota the queued ETA
 * work relies on.
 */
export const CANDIDATE_ROUTING_BUDGET_PER_DAY = 400;

/** Routed drive times are reused this long, so reopening a picker does not re-route. */
export const CANDIDATE_ROUTE_CACHE_SECONDS = 10 * 60;

const NO_ROUTE = "none";

/** About 100 m: drivers at the same yard share a cached drive time. */
function roundedPoint({ latitude, longitude }: RoutingCoordinates) {
  return `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
}

/**
 * Routed drive times for the candidates list: one matrix request for the
 * origins not cached, within a small app-wide budget, outside any
 * transaction. Never throws: a missing provider, an exhausted budget, a
 * timeout or an error leaves the caller's estimates in place.
 */
@Injectable()
export class CandidateRoutingService {
  private readonly logger = new Logger(CandidateRoutingService.name);

  constructor(
    private readonly routing: RoutingClient,
    @InjectRedis() private readonly redis: RedisService
  ) {}

  /** Seconds from each origin to `pickup`; null where only an estimate is available. */
  async driveSeconds(
    origins: readonly RoutingCoordinates[],
    pickup: RoutingCoordinates
  ): Promise<(number | null)[]> {
    if (origins.length === 0 || !this.routing.isConfigured()) {
      return origins.map(() => null);
    }

    try {
      return await withDeadline(
        this.cachedOrRouted(origins, pickup),
        CANDIDATE_LOOKUP_DEADLINE_MS
      );
    } catch (error) {
      // Ranking still works on estimates; the picker must never fail or wait on routing.
      this.logger.warn(
        `Candidate routing unavailable: ${error instanceof Error ? error.message : "unknown error"}`
      );

      return origins.map(() => null);
    }
  }

  private async cachedOrRouted(
    origins: readonly RoutingCoordinates[],
    pickup: RoutingCoordinates
  ) {
    const keys = origins.map(
      (origin) =>
        `roster-candidates:drive:${roundedPoint(origin)}:${roundedPoint(pickup)}`
    );

    const cached = await this.redis.mget(...keys);
    const missing = origins.filter((_, index) => cached[index] === null);

    const routed = await this.routeMissing(missing, pickup);

    await this.cache(
      keys.filter((_, index) => cached[index] === null),
      routed
    );

    let next = 0;

    return cached.map((value) => {
      if (value !== null) {
        return value === NO_ROUTE ? null : Number(value);
      }

      const seconds = routed[next];
      next += 1;

      return seconds ?? null;
    });
  }

  /**
   * One matrix request for the origins not cached, within the budget. A
   * provider failure leaves them estimated and keeps the cached ones.
   */
  private async routeMissing(
    missing: readonly RoutingCoordinates[],
    pickup: RoutingCoordinates
  ): Promise<(number | null)[]> {
    if (missing.length === 0 || !(await this.takeBudget())) {
      return [];
    }

    try {
      return await this.routing.drivingDurationsTo(
        missing,
        pickup,
        CANDIDATE_ROUTING_TIMEOUT_MS
      );
    } catch (error) {
      // The estimates stand for these origins; the next opening tries again.
      this.logger.warn(
        `Candidate routing request failed: ${error instanceof Error ? error.message : "unknown error"}`
      );

      return [];
    }
  }

  /** One unit of this minute's and this day's app-wide budget, or false once either is spent. */
  private async takeBudget() {
    const now = Date.now();

    const withinMinute = await this.takeFrom(
      `roster-candidates:routing-budget:minute:${Math.floor(now / 60_000)}`,
      CANDIDATE_ROUTING_BUDGET_PER_MINUTE,
      120
    );

    return (
      withinMinute &&
      this.takeFrom(
        `roster-candidates:routing-budget:day:${Math.floor(now / 86_400_000)}`,
        CANDIDATE_ROUTING_BUDGET_PER_DAY,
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

  private async cache(keys: string[], routed: readonly (number | null)[]) {
    if (routed.length === 0) {
      return;
    }

    const pipeline = this.redis.pipeline();

    for (const [index, key] of keys.entries()) {
      const seconds = routed[index];

      pipeline.set(
        key,
        seconds === null || seconds === undefined ? NO_ROUTE : String(seconds),
        "EX",
        CANDIDATE_ROUTE_CACHE_SECONDS
      );
    }

    await pipeline.exec();
  }
}

const TIMED_OUT: unique symbol = Symbol("timed out");

/** Resolves after `ms`, or as soon as `signal` aborts. */
async function expiry(
  ms: number,
  signal: AbortSignal
): Promise<typeof TIMED_OUT> {
  try {
    return await delay(ms, TIMED_OUT, { signal });
  } catch {
    // Aborted once the work settled: the race is decided and this is unread.
    return TIMED_OUT;
  }
}

/** `work`'s result, or a rejection once `ms` pass without it settling. */
async function withDeadline<T>(
  work: Promise<T>,
  ms: number
): Promise<Awaited<T>> {
  const timer = new AbortController();

  try {
    const outcome = await Promise.race([work, expiry(ms, timer.signal)]);

    if (outcome === TIMED_OUT) {
      throw new Error(`timed out after ${ms} ms`);
    }

    return outcome;
  } finally {
    timer.abort();
  }
}
