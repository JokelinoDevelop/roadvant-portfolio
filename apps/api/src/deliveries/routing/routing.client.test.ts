import { afterEach, describe, expect, it, vi } from "vitest";

import { env } from "@/env";

import { RoutingUnavailableError } from "./routing-unavailable.error";
import { RoutingClient } from "./routing.client";

/** What an OSRM or OpenRouteService answer can look like. */
type RoutingResponseBody =
  | {
      code: string;
      routes?: {
        distance: number;
        duration: number;
        legs?: { distance: number }[];
        geometry?: string;
      }[];
    }
  | {
      routes: {
        summary: { distance?: number; duration?: number };
        segments?: { distance?: number }[];
        geometry?: string;
      }[];
    }
  | { error: string | { code: number; message: string } };

function respondWith(body: RoutingResponseBody, status = 200) {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json(body, { status }));

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

type MatrixResponseBody =
  | { code: string; durations: (number | null)[][] }
  | { durations: number[][] }
  | { error: string };

function respondWithMatrix(body: MatrixResponseBody, status = 200) {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json(body, { status }));

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

function useRouting(settings: Partial<typeof env>) {
  Object.assign(env, {
    ROUTING_PROVIDER: undefined,
    ROUTING_BASE_URL: undefined,
    ROUTING_API_KEY: undefined,
    ...settings,
  });
}

describe(RoutingClient, () => {
  const client = new RoutingClient();
  const route = "-84.55900,33.73400;-88.13000,41.50000";

  afterEach(() => {
    vi.unstubAllGlobals();
    useRouting({});
  });

  describe("OSRM", () => {
    it("requests the waypoints in order and returns whole metres and seconds", async () => {
      useRouting({
        ROUTING_PROVIDER: "osrm",
        ROUTING_BASE_URL: "https://osrm.test/",
      });

      const fetchMock = respondWith({
        code: "Ok",
        routes: [
          {
            distance: 1_152_000.6,
            duration: 41_000.4,
            legs: [{ distance: 1_152_000.6 }],
          },
        ],
      });

      await expect(client.drivingRoute(route)).resolves.toStrictEqual({
        distanceMeters: 1_152_001,
        durationSeconds: 41_000,
        legDistancesMeters: [1_152_001],
      });

      expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
        `https://osrm.test/route/v1/driving/${route}?overview=false`
      );
    });

    it("asks for a simplified encoded road only when the caller wants it", async () => {
      useRouting({
        ROUTING_PROVIDER: "osrm",
        ROUTING_BASE_URL: "https://osrm.test/",
      });

      const fetchMock = respondWith({
        code: "Ok",
        routes: [
          {
            distance: 1000,
            duration: 60,
            legs: [{ distance: 1000 }],
            geometry: "_p~iF~ps|U_ulLnnqC",
          },
        ],
      });

      await expect(
        client.drivingRoute(route, { path: true })
      ).resolves.toMatchObject({ encodedPath: "_p~iF~ps|U_ulLnnqC" });

      expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
        `https://osrm.test/route/v1/driving/${route}?overview=simplified&geometries=polyline`
      );
    });

    it("distinguishes no drivable route from a service failure", async () => {
      useRouting({
        ROUTING_PROVIDER: "osrm",
        ROUTING_BASE_URL: "https://osrm.test/",
      });

      respondWith({ code: "NoRoute" }, 400);
      await expect(client.drivingRoute(route)).resolves.toBeNull();

      respondWith({
        code: "Ok",
        routes: [{ distance: 10, duration: 1, legs: [] }],
      });

      // A leg count that does not match the waypoints is not trusted.
      await expect(client.drivingRoute(route)).rejects.toBeInstanceOf(
        RoutingUnavailableError
      );

      respondWith({ code: "TooBig" }, 400);

      await expect(client.drivingRoute(route)).rejects.toBeInstanceOf(
        RoutingUnavailableError
      );
    });
  });

  describe("OpenRouteService", () => {
    it("asks for a truck route through the waypoints with the API key", async () => {
      useRouting({
        ROUTING_PROVIDER: "openrouteservice",
        ROUTING_API_KEY: "ors-key",
      });

      const fetchMock = respondWith({
        routes: [
          {
            segments: [{ distance: 1_190_400.4 }],
            summary: { distance: 1_190_400.4, duration: 43_200.6 },
          },
        ],
      });

      await expect(client.drivingRoute(route)).resolves.toStrictEqual({
        distanceMeters: 1_190_400,
        durationSeconds: 43_201,
        legDistancesMeters: [1_190_400],
      });

      const [url, init] = fetchMock.mock.calls[0] ?? [];

      expect(String(url)).toBe(
        "https://api.openrouteservice.org/v2/directions/driving-hgv"
      );

      expect(init?.headers).toMatchObject({ Authorization: "ors-key" });

      expect(JSON.parse(String(init?.body))).toMatchObject({
        coordinates: [
          [-84.559, 33.734],
          [-88.13, 41.5],
        ],
      });
    });

    it("returns the encoded road when asked, and asks for none otherwise", async () => {
      useRouting({
        ROUTING_PROVIDER: "openrouteservice",
        ROUTING_API_KEY: "ors-key",
      });

      const response = {
        routes: [
          {
            segments: [{ distance: 1000 }],
            summary: { distance: 1000, duration: 60 },
            geometry: "_p~iF~ps|U_ulLnnqC",
          },
        ],
      };

      const withPath = respondWith(response);

      await expect(
        client.drivingRoute(route, { path: true })
      ).resolves.toMatchObject({ encodedPath: "_p~iF~ps|U_ulLnnqC" });

      expect(
        JSON.parse(String(withPath.mock.calls[0]?.[1]?.body))
      ).toMatchObject({ geometry: true });

      const withoutPath = respondWith(response);

      await expect(client.drivingRoute(route)).resolves.not.toHaveProperty(
        "encodedPath"
      );

      expect(
        JSON.parse(String(withoutPath.mock.calls[0]?.[1]?.body))
      ).toMatchObject({ geometry: false });
    });

    it("stores no route as null but retries rate limits and outages", async () => {
      useRouting({
        ROUTING_PROVIDER: "openrouteservice",
        ROUTING_API_KEY: "ors-key",
      });

      respondWith({ error: { code: 2009, message: "Route not found" } }, 404);
      await expect(client.drivingRoute(route)).resolves.toBeNull();

      respondWith({ error: { code: 2010, message: "Point not found" } }, 404);
      await expect(client.drivingRoute(route)).resolves.toBeNull();

      respondWith({ error: "Rate limit exceeded" }, 429);

      await expect(client.drivingRoute(route)).rejects.toMatchObject({
        recoverable: true,
      });

      respondWith({ error: "Quota exceeded" }, 403);

      await expect(client.drivingRoute(route)).rejects.toMatchObject({
        recoverable: true,
      });
    });

    it("uses a self-hosted base URL and reads an omitted zero distance and duration as 0", async () => {
      useRouting({
        ROUTING_PROVIDER: "openrouteservice",
        ROUTING_API_KEY: "ors-key",
        ROUTING_BASE_URL: "http://ors.internal:8080/ors/",
      });

      const fetchMock = respondWith({
        routes: [{ segments: [{}], summary: {} }],
      });

      await expect(client.drivingRoute(route)).resolves.toStrictEqual({
        distanceMeters: 0,
        durationSeconds: 0,
        legDistancesMeters: [0],
      });

      expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
        "http://ors.internal:8080/ors/v2/directions/driving-hgv"
      );
    });
  });

  describe("drive times to one destination", () => {
    const origins = [
      { latitude: 39.96, longitude: -83 },
      { latitude: 41.5, longitude: -81.69 },
    ];

    const pickup = { latitude: 39.1, longitude: -84.51 };

    it("asks OSRM for one table from every origin to the pickup", async () => {
      useRouting({
        ROUTING_PROVIDER: "osrm",
        ROUTING_BASE_URL: "https://osrm.test/",
      });

      const fetchMock = respondWithMatrix({
        code: "Ok",
        durations: [[6120.4], [null]],
      });

      await expect(
        client.drivingDurationsTo(origins, pickup, 2000)
      ).resolves.toStrictEqual([6120, null]);

      expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
        "https://osrm.test/table/v1/driving/-83,39.96;-81.69,41.5;-84.51,39.1?sources=0%3B1&destinations=2&annotations=duration"
      );
    });

    it("asks OpenRouteService for a truck matrix and fails on a rate limit", async () => {
      useRouting({
        ROUTING_PROVIDER: "openrouteservice",
        ROUTING_API_KEY: "ors-key",
      });

      const fetchMock = respondWithMatrix({ durations: [[3600], [7200]] });

      await expect(
        client.drivingDurationsTo(origins, pickup, 2000)
      ).resolves.toStrictEqual([3600, 7200]);

      expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
        JSON.stringify({
          locations: [
            [-83, 39.96],
            [-81.69, 41.5],
            [-84.51, 39.1],
          ],
          sources: [0, 1],
          destinations: [2],
          metrics: ["duration"],
        })
      );

      respondWithMatrix({ error: "Rate limit exceeded" }, 429);

      await expect(
        client.drivingDurationsTo(origins, pickup, 2000)
      ).rejects.toBeInstanceOf(RoutingUnavailableError);
    });
  });
});
