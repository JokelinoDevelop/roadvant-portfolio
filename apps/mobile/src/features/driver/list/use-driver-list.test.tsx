import { client, configureApiClient } from "@roadvant/api-client";
import type { DriverRequestListResponseDtoOutput } from "@roadvant/api-client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createQueryClient } from "@/lib/tanstack-query/query-client";

import { useDriverList } from "./use-driver-list";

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
let unexpectedRequests: string[];
function Wrapper({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

function verifyRequest(request: Request) {
  const url = new URL(request.url);

  if (
    request.method !== "GET" ||
    url.origin !== "https://api.test" ||
    url.pathname !== "/api/v1/driver/requests" ||
    url.searchParams.get("view") !== "requests" ||
    !["1", "2"].includes(url.searchParams.get("page") ?? "") ||
    url.searchParams.get("pageSize") !== "20"
  ) {
    unexpectedRequests.push(`${request.method} ${request.url}`);

    throw new Error("Unexpected driver read request");
  }
}

describe("driver list pagination", () => {
  beforeEach(() => {
    queryClient = createQueryClient();
    unexpectedRequests = [];
    configureApiClient({ baseUrl: "https://api.test" });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();

    client.setConfig({
      ...initialClientConfig,
      fetch: initialClientConfig.fetch,
      baseUrl: initialClientConfig.baseUrl,
      credentials: initialClientConfig.credentials,
    });

    if (unexpectedRequests.length > 0) {
      throw new Error(
        `Unexpected HTTP requests: ${unexpectedRequests.join(", ")}`
      );
    }
  });

  it("accumulates pages, retains rows after a failed refresh, and restarts at page one on success", async () => {
    let refreshed = false;
    let fail = false;

    client.setConfig({
      fetch: (input) => {
        const request = new Request(input);
        verifyRequest(request);

        if (fail) {
          return Promise.resolve(
            Response.json({ message: "Forbidden" }, { status: 403 })
          );
        }

        const number = Number(new URL(request.url).searchParams.get("page"));

        return Promise.resolve(
          Response.json(
            page(
              number,
              number === 1 ? [refreshed ? "new" : "first"] : ["second"]
            )
          )
        );
      },
    });

    const { result } = renderHook(() => useDriverList("a", "requests", true), {
      wrapper: Wrapper,
    });

    await waitFor(() =>
      expect(result.current.items.map((item) => item.id)).toStrictEqual([
        "first",
      ])
    );

    act(() => result.current.loadMore());

    await waitFor(() =>
      expect(result.current.items.map((item) => item.id)).toStrictEqual([
        "first",
        "second",
      ])
    );

    fail = true;

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.items.map((item) => item.id)).toStrictEqual([
      "first",
      "second",
    ]);

    await waitFor(() => expect(result.current.error).toBeTruthy());
    fail = false;
    refreshed = true;

    await act(async () => {
      await result.current.refresh();
    });

    await waitFor(() =>
      expect(result.current.items.map((item) => item.id)).toStrictEqual(["new"])
    );

    act(() => result.current.loadMore());

    await waitFor(() =>
      expect(result.current.items.map((item) => item.id)).toStrictEqual([
        "new",
        "second",
      ])
    );
  });

  it("discards later cached pages from an earlier screen visit when refreshing", async () => {
    let changed = false;
    const nextPage = Promise.withResolvers<Response>();

    client.setConfig({
      fetch: (input) => {
        const request = new Request(input);
        verifyRequest(request);

        if (!(request instanceof Request)) {
          throw new Error("Expected a Request");
        }

        const number = Number(new URL(request.url).searchParams.get("page"));

        if (changed && number === 2) {
          return nextPage.promise;
        }

        return Promise.resolve(
          Response.json(
            page(number, [changed ? `new-${number}` : `old-${number}`])
          )
        );
      },
    });

    const firstVisit = renderHook(() => useDriverList("a", "requests", true), {
      wrapper: Wrapper,
    });

    await waitFor(() =>
      expect(firstVisit.result.current.items).toHaveLength(1)
    );

    act(() => firstVisit.result.current.loadMore());

    await waitFor(() =>
      expect(firstVisit.result.current.items).toHaveLength(2)
    );

    firstVisit.unmount();

    const secondVisit = renderHook(() => useDriverList("a", "requests", true), {
      wrapper: Wrapper,
    });

    changed = true;

    await act(async () => {
      await secondVisit.result.current.refresh();
    });

    await waitFor(() =>
      expect(
        secondVisit.result.current.items.map((item) => item.id)
      ).toStrictEqual(["new-1"])
    );

    act(() => secondVisit.result.current.loadMore());

    await waitFor(() =>
      expect(secondVisit.result.current.isFetching).toBeTruthy()
    );

    expect(
      secondVisit.result.current.items.map((item) => item.id)
    ).toStrictEqual(["new-1"]);

    await act(() => {
      nextPage.resolve(Response.json(page(2, ["new-2"])));

      return nextPage.promise;
    });

    await waitFor(() =>
      expect(
        secondVisit.result.current.items.map((item) => item.id)
      ).toStrictEqual(["new-1", "new-2"])
    );
  });

  it("deduplicates moving page boundaries and simultaneous load-more calls", async () => {
    const second = Promise.withResolvers<Response>();
    let secondCalls = 0;

    client.setConfig({
      fetch: (input) => {
        const request = new Request(input);
        verifyRequest(request);

        if (new URL(request.url).searchParams.get("page") === "2") {
          secondCalls += 1;

          return second.promise;
        }

        return Promise.resolve(Response.json(page(1, ["first"])));
      },
    });

    const { result } = renderHook(() => useDriverList("a", "requests", true), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.items).toHaveLength(1));

    act(() => {
      result.current.loadMore();
      result.current.loadMore();
    });

    await waitFor(() => expect(secondCalls).toBe(1));

    await act(async () => {
      second.resolve(Response.json(page(2, ["first", "second"])));
      await second.promise;
    });

    await waitFor(() =>
      expect(result.current.items.map((item) => item.id)).toStrictEqual([
        "first",
        "second",
      ])
    );
  });

  it("settles a refresh when the departing session clears its cache", async () => {
    const response = Promise.withResolvers<Response>();
    let refreshing = false;

    client.setConfig({
      fetch: (input) => {
        verifyRequest(new Request(input));

        return refreshing
          ? response.promise
          : Promise.resolve(Response.json(page(1, ["first"])));
      },
    });

    const { result } = renderHook(() => useDriverList("a", "requests", true), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.items).toHaveLength(1));

    refreshing = true;
    let refresh: Promise<void> | undefined;

    act(() => {
      refresh = result.current.refresh();
    });

    await waitFor(() => expect(result.current.isRefreshing).toBeTruthy());

    await act(async () => {
      queryClient.clear();
      await expect(refresh).resolves.toBeUndefined();
    });
  });
});
