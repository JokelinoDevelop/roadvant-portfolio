import { setTimeout as delay } from "node:timers/promises";

import { Injectable, Logger } from "@nestjs/common";
import { z } from "zod";

import { GeocodingClient } from "@/core/geocoding/geocoding.client";
import { InjectRedis } from "@/core/redis/redis.provider";
import type { RedisService } from "@/core/redis/redis.provider";
import { env } from "@/env";

import { fromNominatimPlace } from "./address-search.adapter";
import type {
  AddressSearchResponseInput,
  AddressSearchResult,
} from "./dto/address-search.dto";

/** Matches shown under the saved places. */
export const ADDRESS_SEARCH_LIMIT = 6;

/** The field is interactive: past this, it says the search is unavailable. */
export const ADDRESS_SEARCH_TIMEOUT_MS = 4000;

/** Answers are reused this long; addresses rarely move. */
export const ADDRESS_SEARCH_CACHE_SECONDS = 7 * 86_400;

/**
 * Lookups per second across the app. Nominatim's usage policy allows one,
 * so typing in several composers at once queues rather than gets blocked.
 */
export const ADDRESS_SEARCH_PER_SECOND = 1;

const cachedResultsSchema = z.array(
  z.object({
    name: z.string(),
    street: z.string().nullable(),
    city: z.string().nullable(),
    region: z.string().nullable(),
    postalCode: z.string().nullable(),
    country: z.string().nullable(),
    timeZone: z.string(),
    latitude: z.number(),
    longitude: z.number(),
  })
);

/**
 * Address lookups for a stop being planned, through the geocoder the stops
 * already use. Cached per query and held to the provider's rate, outside any
 * transaction. Never throws: geocoding turned off answers `disabled`, and a
 * busy or failing provider answers `unavailable`, so the composer can fall
 * back to a typed address.
 */
@Injectable()
export class AddressSearchService {
  private readonly logger = new Logger(AddressSearchService.name);

  constructor(
    private readonly geocoding: GeocodingClient,
    @InjectRedis() private readonly redis: RedisService
  ) {}

  async search(query: string): Promise<AddressSearchResponseInput> {
    if (!env.STOP_GEOCODING_ENABLED) {
      return { status: "disabled", results: [] };
    }

    const cacheKey = `address-search:v1:${query.trim().toLowerCase().replaceAll(/\s+/gu, " ")}`;

    try {
      const cached = await this.redis.get(cacheKey);

      if (cached !== null) {
        return {
          status: "ok",
          results: cachedResultsSchema.parse(JSON.parse(cached)),
        };
      }

      if (!(await this.takeTurn())) {
        return { status: "unavailable", results: [] };
      }

      const results = await this.lookUp(query);

      await this.redis.set(
        cacheKey,
        JSON.stringify(results),
        "EX",
        ADDRESS_SEARCH_CACHE_SECONDS
      );

      return { status: "ok", results };
    } catch (error) {
      // The composer offers a typed address instead; the next keystroke tries again.
      this.logger.warn(
        `Address search unavailable: ${error instanceof Error ? error.message : "unknown error"}`
      );

      return { status: "unavailable", results: [] };
    }
  }

  private async lookUp(query: string): Promise<AddressSearchResult[]> {
    const places = await this.geocoding.searchPlaces(
      query,
      ADDRESS_SEARCH_LIMIT,
      ADDRESS_SEARCH_TIMEOUT_MS
    );

    return places.map(fromNominatimPlace);
  }

  /**
   * This second's lookup, else the next second's: a request arriving while
   * another holds the turn waits at most a second, then gives up.
   */
  private async takeTurn() {
    if (await this.takeSecond(Date.now())) {
      return true;
    }

    await delay(1000 - (Date.now() % 1000));

    return this.takeSecond(Date.now());
  }

  private async takeSecond(now: number) {
    const key = `address-search:budget:${Math.floor(now / 1000)}`;
    const used = await this.redis.incr(key);

    if (used === 1) {
      await this.redis.expire(key, 5);
    }

    return used <= ADDRESS_SEARCH_PER_SECOND;
  }
}
