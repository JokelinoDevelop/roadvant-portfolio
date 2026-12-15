import { Injectable } from "@nestjs/common";
import { z } from "zod";

import { env } from "@/env";

import type {
  GeocodableAddress,
  GeocodedCoordinates,
} from "./geocodable-address";

const REQUEST_TIMEOUT_MS = 10_000;

const searchResponseSchema = z.array(
  z.object({
    lat: z.coerce.number().min(-90).max(90),
    lon: z.coerce.number().min(-180).max(180),
  })
);

/** The address parts of a free-text match; any may be missing. */
const placeAddressSchema = z
  .object({
    house_number: z.string(),
    road: z.string(),
    city: z.string(),
    town: z.string(),
    village: z.string(),
    hamlet: z.string(),
    municipality: z.string(),
    state: z.string(),
    postcode: z.string(),
    country: z.string(),
  })
  .partial();

const placeSearchResponseSchema = z.array(
  z.object({
    lat: z.coerce.number().min(-90).max(90),
    lon: z.coerce.number().min(-180).max(180),
    name: z.string().nullish(),
    display_name: z.string(),
    address: placeAddressSchema.default({}),
  })
);

/** A free-text match as the Nominatim-compatible service describes it. */
export type GeocodedPlace = z.infer<typeof placeSearchResponseSchema>[number];

export class GeocodingUnavailableError extends Error {
  constructor(status: number) {
    super(`Geocoding service responded with HTTP ${status}`);
    this.name = "GeocodingUnavailableError";
  }
}

/** Nominatim-compatible structured address search. */
@Injectable()
export class GeocodingClient {
  /**
   * Resolve an address to the service's best match. Returns null when the
   * address matches nothing; throws when the service cannot answer, so the
   * caller can retry rather than record a miss.
   */
  async geocode(
    address: GeocodableAddress
  ): Promise<GeocodedCoordinates | null> {
    const response = await fetch(searchUrl(address), {
      headers: {
        Accept: "application/json",
        "User-Agent": env.GEOCODING_USER_AGENT,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new GeocodingUnavailableError(response.status);
    }

    const [match] = searchResponseSchema.parse(await response.json());

    return match ? { latitude: match.lat, longitude: match.lon } : null;
  }

  /**
   * Places matching free text, best first, with their address parts. An
   * empty list when nothing matches; throws when the service cannot answer.
   */
  async searchPlaces(
    query: string,
    limit: number,
    timeoutMs: number
  ): Promise<GeocodedPlace[]> {
    const url = new URL("search", env.GEOCODING_BASE_URL);

    url.searchParams.set("q", query);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", String(limit));

    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "Accept-Language": "en",
        "User-Agent": env.GEOCODING_USER_AGENT,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      throw new GeocodingUnavailableError(response.status);
    }

    return placeSearchResponseSchema.parse(await response.json());
  }
}

function searchUrl(address: GeocodableAddress) {
  const url = new URL("search", env.GEOCODING_BASE_URL);

  const params = {
    street: address.street,
    city: address.city,
    state: address.region,
    postalcode: address.postalCode,
    country: address.country,
  };

  for (const [name, value] of Object.entries(params)) {
    if (value?.trim()) {
      url.searchParams.set(name, value.trim());
    }
  }

  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");

  return url;
}
