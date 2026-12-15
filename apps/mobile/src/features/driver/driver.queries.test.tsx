// @vitest-environment node
import { client, configureApiClient } from "@roadvant/api-client";
import type { DriverRequestListResponseDtoOutput } from "@roadvant/api-client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createQueryClient } from "@/lib/tanstack-query/query-client";

import { driverQueries } from "./driver.queries";

function page(
  pageNumber: number,
  ids: string[]
): DriverRequestListResponseDtoOutput {
  return {
    data: ids.map((id) => ({
      id,
      email: "driver@example.com",
      state: "pending",
      startedAt: null,
      deliveryId: `delivery-${id}`,
      loadNumber: id,
      deliveryStatus: "awaiting_driver",
      completedAt: null,
      pickup: null,
      dropoff: null,
      brokerName: "Cedar Ridge",
      carrierName: null,
      truckNumber: null,
      trailerNumber: null,
      rateCents: null,
      expiresAt: null,
      drivingDistanceMeters: null,
      ratePerMileCents: null,
      equipmentType: null,
      trailerLengthFt: null,
      weightLb: null,
      palletCount: null,
      pickupDistanceMeters: null,
      sentAt: "2026-11-10T08:00:00.000Z",
      isUnseen: false,
      stopProgress: { total: 0, departed: 0, next: null },
      tracking: null,
    })),
    meta: { page: pageNumber, pageCount: 2, pageSize: 20, total: 21 },
  };
}

const initialClientConfig = client.getConfig();

let queryClient: ReturnType<typeof createQueryClient>;

describe("driver query factories", () => {
  beforeEach(() => {
    queryClient = createQueryClient();
    configureApiClient({ baseUrl: "https://api.test" });
  });

  afterEach(() => {
    queryClient.clear();

    client.setConfig({
      ...initialClientConfig,
      fetch: initialClientConfig.fetch,
      baseUrl: initialClientConfig.baseUrl,
      credentials: initialClientConfig.credentials,
    });
  });

  it("separates users, views and pages and uses accepted-work endpoints", async () => {
    const urls: string[] = [];

    client.setConfig({
      fetch: (request) => {
        const incoming = new Request(request);
        expect(incoming.method).toBe("GET");
        expect(new URL(incoming.url).origin).toBe("https://api.test");
        urls.push(incoming.url);

        return Promise.resolve(Response.json(page(1, [String(urls.length)])));
      },
    });

    const results = await Promise.all([
      queryClient.fetchInfiniteQuery(driverQueries.list("a", "requests")),
      queryClient.fetchInfiniteQuery(driverQueries.list("b", "requests")),
      queryClient.fetchInfiniteQuery(driverQueries.list("a", "active")),
      queryClient.fetchInfiniteQuery(driverQueries.list("a", "history")),
      queryClient.fetchInfiniteQuery(driverQueries.list("a", "requests", 10)),
    ]);

    expect(
      new Set(results.map((result) => result.pages[0]?.data[0]?.id)).size
    ).toBe(5);

    expect(
      urls.map((url) => {
        const parsed = new URL(url);

        return [
          parsed.pathname,
          parsed.searchParams.get("view"),
          parsed.searchParams.get("page"),
        ];
      })
    ).toStrictEqual([
      ["/api/v1/driver/requests", "requests", "1"],
      ["/api/v1/driver/requests", "requests", "1"],
      ["/api/v1/driver/deliveries", "active", "1"],
      ["/api/v1/driver/deliveries", "history", "1"],
      ["/api/v1/driver/requests", "requests", "1"],
    ]);
  });

  it("sends the driver's position only for Near me, and caches each position separately", async () => {
    const searches: URLSearchParams[] = [];

    client.setConfig({
      fetch: (request) => {
        searches.push(new URL(new Request(request).url).searchParams);

        return Promise.resolve(
          Response.json(page(1, [String(searches.length)]))
        );
      },
    });

    const skopje = { latitude: 42, longitude: 21.43 };
    const ohrid = { latitude: 41.12, longitude: 20.8 };

    const results = await Promise.all([
      queryClient.fetchInfiniteQuery(
        driverQueries.list("a", "near_me", 20, skopje)
      ),
      queryClient.fetchInfiniteQuery(
        driverQueries.list("a", "near_me", 20, ohrid)
      ),
      queryClient.fetchInfiniteQuery(
        driverQueries.list("a", "requests", 20, skopje)
      ),
    ]);

    expect(
      new Set(results.map((result) => result.pages[0]?.data[0]?.id)).size
    ).toBe(3);

    expect(
      searches.map((search) => [
        search.get("view"),
        search.get("latitude"),
        search.get("longitude"),
      ])
    ).toStrictEqual([
      ["near_me", "42", "21.43"],
      ["near_me", "41.12", "20.8"],
      ["requests", null, null],
    ]);
  });

  it.each([400, 422])(
    "does not retry permanent validation status %i",
    async (status) => {
      let calls = 0;

      client.setConfig({
        fetch: () => {
          calls += 1;

          return Promise.resolve(
            Response.json({ message: "Invalid request" }, { status })
          );
        },
      });

      await expect(
        queryClient.fetchQuery(driverQueries.detail("a", "requests", "bad"))
      ).rejects.toThrow("Invalid request");

      expect(calls).toBe(1);
    }
  );
});
