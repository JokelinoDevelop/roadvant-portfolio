import { vi, afterEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";

import { GeocodingClient, GeocodingUnavailableError } from "./geocoding.client";

const address = {
  street: "1 Main",
  city: "Skopje",
  region: null,
  postalCode: " 1000 ",
  country: "MK",
};

type SearchResponseBody = { lat: string; lon: string }[] | { error: string };

function respondWith(body: SearchResponseBody, status = 200) {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json(body, { status }));

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

describe(GeocodingClient, () => {
  const client = new GeocodingClient();

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps the best match's lat/lon strings to coordinates", async () => {
    const fetchMock = respondWith([
      { lat: "41.9981", lon: "21.4254" },
      { lat: "0", lon: "0" },
    ]);

    await expect(client.geocode(address)).resolves.toStrictEqual({
      latitude: 41.9981,
      longitude: 21.4254,
    });

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.pathname).toBe("/search");

    expect(Object.fromEntries(url.searchParams)).toStrictEqual({
      street: "1 Main",
      city: "Skopje",
      postalcode: "1000",
      country: "MK",
      format: "jsonv2",
      limit: "1",
    });
  });

  it("returns null when nothing matches", async () => {
    respondWith([]);

    await expect(client.geocode(address)).resolves.toBeNull();
  });

  it("throws instead of reporting a miss when the service is unavailable", async () => {
    respondWith({ error: "rate limited" }, 429);

    await expect(client.geocode(address)).rejects.toBeInstanceOf(
      GeocodingUnavailableError
    );
  });

  it("rejects out-of-range coordinates rather than storing them", async () => {
    respondWith([{ lat: "141.0", lon: "21.4" }]);

    await expect(client.geocode(address)).rejects.toBeInstanceOf(ZodError);
  });
});
