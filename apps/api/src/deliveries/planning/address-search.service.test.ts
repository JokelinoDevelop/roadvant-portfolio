import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import type { GeocodingClient } from "@/core/geocoding/geocoding.client";
import type { RedisService } from "@/core/redis/redis.provider";
import { env } from "@/env";

import { AddressSearchService } from "./address-search.service";

const joliet = {
  lat: 41.525,
  lon: -88.0817,
  name: "Joliet",
  display_name: "Joliet, Will County, Illinois, United States",
  address: { city: "Joliet", state: "Illinois", country: "United States" },
};

/** Redis's cache and counters, kept in a map. */
function fakeRedis(values: Map<string, string>) {
  const redis = mock<RedisService>();

  redis.get.mockImplementation((key) =>
    Promise.resolve(values.get(String(key)) ?? null)
  );

  redis.set.mockImplementation((key, value) => {
    values.set(String(key), String(value));

    return Promise.resolve("OK");
  });

  redis.incr.mockImplementation((key) => {
    const next = Number(values.get(String(key)) ?? 0) + 1;
    values.set(String(key), String(next));

    return Promise.resolve(next);
  });

  return redis;
}

describe(AddressSearchService, () => {
  const geocoding = mock<GeocodingClient>();
  const stored = new Map<string, string>();
  const redis = fakeRedis(stored);
  const service = new AddressSearchService(geocoding, redis);
  const { searchPlaces } = geocoding;

  const cached = () =>
    [...stored.keys()].filter((key) => key.startsWith("address-search:v1:"));

  const enabled = env.STOP_GEOCODING_ENABLED;

  beforeEach(() => {
    Object.assign(env, { STOP_GEOCODING_ENABLED: true });
    stored.clear();
    searchPlaces.mockReset();
  });

  afterEach(() => {
    Object.assign(env, { STOP_GEOCODING_ENABLED: enabled });
  });

  it("answers from the geocoder once, then from the cache for the same text", async () => {
    searchPlaces.mockResolvedValue([joliet]);

    const first = await service.search("Joliet IL");
    const again = await service.search("  joliet   il ");

    expect(first).toMatchObject({
      status: "ok",
      results: [{ city: "Joliet", timeZone: "America/Chicago" }],
    });

    expect(again).toStrictEqual(first);
    expect(searchPlaces).toHaveBeenCalledOnce();
  });

  it("says it is disabled without asking the geocoder when geocoding is off", async () => {
    Object.assign(env, { STOP_GEOCODING_ENABLED: false });

    await expect(service.search("Joliet")).resolves.toStrictEqual({
      status: "disabled",
      results: [],
    });

    expect(searchPlaces).not.toHaveBeenCalled();
  });

  it("says it is unavailable when the geocoder fails, and caches nothing", async () => {
    searchPlaces.mockRejectedValue(new Error("HTTP 503"));

    await expect(service.search("Joliet")).resolves.toStrictEqual({
      status: "unavailable",
      results: [],
    });

    expect(cached()).toStrictEqual([]);
  });

  it("gives up rather than exceed the provider's one lookup a second", async () => {
    // Another composer already took this second and the next.
    const second = Math.floor(Date.now() / 1000);
    stored.set(`address-search:budget:${second}`, "1");
    stored.set(`address-search:budget:${second + 1}`, "1");

    await expect(service.search("Joliet")).resolves.toStrictEqual({
      status: "unavailable",
      results: [],
    });

    expect(searchPlaces).not.toHaveBeenCalled();
  });
});
