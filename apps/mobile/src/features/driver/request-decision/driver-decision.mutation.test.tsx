import { client, configureApiClient } from "@roadvant/api-client";
import type {
  DriverRequestDetailResponseDtoOutput,
  DriverRequestListResponseDtoOutput,
} from "@roadvant/api-client";
import {
  onlineManager,
  QueryClientProvider,
  useInfiniteQuery,
} from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createQueryClient } from "@/lib/tanstack-query/query-client";

import { driverKeys } from "../driver.keys";
import { driverQueries } from "../driver.queries";
import { useDriverDecision } from "./driver-decision.mutation";

const auth = vi.hoisted(() => ({
  data: {
    session: { id: "session-a" },
    user: { id: "a", emailVerified: true },
  },
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Authentication is an external native boundary.
vi.mock("@/lib/auth-client", () => ({
  authClient: { $store: { atoms: { session: { get: () => auth } } } },
}));

const pendingRequest = {
  id: "r1",
  email: "driver@example.com",
  state: "pending",
  startedAt: null,
  delivery: { id: "d1", loadNumber: "100", status: "awaiting_driver" },
  stops: [],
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
  tracking: null,
} satisfies DriverRequestDetailResponseDtoOutput;

const cachedList = {
  data: [
    {
      id: "r1",
      email: "driver@example.com",
      state: "pending",
      startedAt: null,
      deliveryId: "d1",
      loadNumber: "100",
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
    },
  ],
  meta: { page: 1, pageCount: 2, pageSize: 20, total: 21 },
} satisfies DriverRequestListResponseDtoOutput;

const initialClientConfig = client.getConfig();

let queryClient: ReturnType<typeof createQueryClient>;
let requests: Request[];
let unexpectedRequests: string[];
let respondToRequest: (request: Request) => Promise<Response>;
const onDecisionResolved = vi.fn<(state: "accepted" | "declined") => void>();

function Wrapper({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

function useDecision() {
  return useDriverDecision("a", "r1", onDecisionResolved);
}

describe("driver decisions", () => {
  beforeEach(() => {
    queryClient = createQueryClient();
    requests = [];
    unexpectedRequests = [];
    onDecisionResolved.mockReset();

    auth.data = {
      session: { id: "session-a" },
      user: { id: "a", emailVerified: true },
    };

    onlineManager.setOnline(true);

    respondToRequest = (request) => {
      unexpectedRequests.push(`${request.method} ${request.url}`);

      return Promise.reject(
        new Error("No response configured for this scenario")
      );
    };

    configureApiClient({ baseUrl: "https://api.test" });

    client.setConfig({
      fetch: (input) => {
        const request = new Request(input);
        requests.push(request);
        const { origin, pathname } = new URL(request.url);
        const endpoint = `${request.method} ${pathname}`;

        const allowed = [
          "GET /api/v1/driver/requests/r1",
          "POST /api/v1/driver/requests/r1/accept",
          "POST /api/v1/driver/requests/r1/decline",
          "GET /api/v1/driver/requests",
        ];

        if (origin !== "https://api.test" || !allowed.includes(endpoint)) {
          unexpectedRequests.push(endpoint);

          return Promise.reject(new Error(`Unexpected request: ${endpoint}`));
        }

        return respondToRequest(request);
      },
    });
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

    onlineManager.setOnline(true);
    vi.useRealTimers();

    if (unexpectedRequests.length > 0) {
      throw new Error(
        `Unexpected HTTP requests: ${unexpectedRequests.join(", ")}`
      );
    }
  });

  it.each(["accept", "decline"] as const)(
    "confirms %s and refreshes only that driver’s caches",
    async (decision) => {
      respondToRequest = (request) =>
        Promise.resolve(
          Response.json(
            request.method === "POST"
              ? { state: decision === "accept" ? "accepted" : "declined" }
              : pendingRequest
          )
        );

      for (const view of ["requests", "active", "history"] as const) {
        queryClient.setQueryData(driverKeys.infiniteList("a", view, 20), {
          pages: [
            cachedList,
            { ...cachedList, meta: { ...cachedList.meta, page: 2 } },
          ],
          pageParams: [1, 2],
        });
      }

      queryClient.setQueryData(driverKeys.infiniteList("b", "requests", 20), {
        pages: [cachedList],
        pageParams: [1],
      });

      queryClient.setQueryData(
        driverKeys.detail("a", "requests", "r1"),
        pendingRequest
      );

      const { result } = renderHook(useDecision, { wrapper: Wrapper });

      await act(async () => {
        await result.current.submit(decision);
      });

      expect(
        requests.map((request) => [
          request.method,
          new URL(request.url).pathname,
        ])
      ).toStrictEqual([
        ["GET", "/api/v1/driver/requests/r1"],
        ["POST", `/api/v1/driver/requests/r1/${decision}`],
      ]);

      expect(onDecisionResolved).toHaveBeenCalledExactlyOnceWith(
        decision === "accept" ? "accepted" : "declined"
      );

      for (const view of ["requests", "active", "history"] as const) {
        expect(
          queryClient.getQueryState(driverKeys.infiniteList("a", view, 20))
            ?.isInvalidated
        ).toBeTruthy();
      }

      expect(
        queryClient.getQueryState(driverKeys.infiniteList("b", "requests", 20))
      ).toMatchObject({
        isInvalidated: false,
        data: { pages: [cachedList], pageParams: [1] },
      });

      expect(
        queryClient.getQueryData(driverKeys.detail("a", "requests", "r1"))
      ).toMatchObject({
        state: decision === "accept" ? "accepted" : "declined",
        delivery: {
          status: decision === "accept" ? "active" : "awaiting_driver",
        },
      });
    }
  );

  it("blocks parallel decisions for the same request, even across mounted copies", async () => {
    const response = Promise.withResolvers<Response>();

    respondToRequest = (request) =>
      request.method === "POST"
        ? response.promise
        : Promise.resolve(Response.json(pendingRequest));

    const { result } = renderHook(
      () => ({ first: useDecision(), second: useDecision() }),
      { wrapper: Wrapper }
    );

    let submission: Promise<void>;

    act(() => {
      submission = result.current.first.submit("accept");
    });

    await waitFor(() =>
      expect(
        requests.filter((request) => request.method === "POST")
      ).toHaveLength(1)
    );

    await act(async () => {
      await result.current.second.submit("decline");
    });

    expect(
      requests.filter((request) => request.method === "POST")
    ).toHaveLength(1);

    await act(async () => {
      response.resolve(Response.json({ state: "accepted" }));
      await submission;
    });
  });

  it("does not replay offline decisions when connectivity returns", async () => {
    vi.useFakeTimers();
    const { result } = renderHook(useDecision, { wrapper: Wrapper });
    onlineManager.setOnline(false);

    await act(async () => {
      await result.current.submit("accept");
    });

    await act(async () => {
      onlineManager.setOnline(true);
      await vi.runAllTimersAsync();
    });

    expect(queryClient.isMutating()).toBe(0);
    expect(requests).toHaveLength(0);
    expect(onDecisionResolved).not.toHaveBeenCalled();
  });

  it("does not submit a stale cached request that has already been accepted", async () => {
    queryClient.setQueryData(
      driverKeys.detail("a", "requests", "r1"),
      pendingRequest
    );

    respondToRequest = () =>
      Promise.resolve(
        Response.json({
          ...pendingRequest,
          state: "accepted",
          startedAt: null,
          delivery: { ...pendingRequest.delivery, status: "active" },
        })
      );

    const { result } = renderHook(useDecision, { wrapper: Wrapper });

    await act(async () => {
      await result.current.submit("decline");
    });

    expect(requests.map((request) => request.method)).toStrictEqual(["GET"]);

    expect(onDecisionResolved).toHaveBeenCalledExactlyOnceWith("accepted");
  });

  it("treats an expired offer as unavailable instead of retrying the decision", async () => {
    respondToRequest = (request) =>
      Promise.resolve(
        request.method === "POST"
          ? Response.json(
              { message: "Driver request expired" },
              { status: 410 }
            )
          : Response.json(pendingRequest)
      );

    const { result } = renderHook(useDecision, { wrapper: Wrapper });

    await act(async () => {
      await result.current.submit("accept");
    });

    expect({
      unavailable: result.current.isUnavailable,
      message: result.current.message,
      cached: queryClient.getQueryData(
        driverKeys.detail("a", "requests", "r1")
      ),
    }).toStrictEqual({
      unavailable: true,
      message: "This request expired. Ask the broker to send a new one.",
      cached: undefined,
    });

    expect(onDecisionResolved).not.toHaveBeenCalled();
  });

  it("keeps confirmed success successful when the following list refresh fails", async () => {
    let committed = false;

    respondToRequest = (request) => {
      if (request.method === "POST") {
        committed = true;

        return Promise.resolve(Response.json({ state: "accepted" }));
      }

      if (new URL(request.url).pathname.endsWith("/r1")) {
        return Promise.resolve(Response.json(pendingRequest));
      }

      return Promise.resolve(
        committed
          ? Response.json({ message: "unavailable" }, { status: 403 })
          : Response.json(cachedList)
      );
    };

    const { result } = renderHook(
      () => ({
        decision: useDecision(),
        list: useInfiniteQuery(driverQueries.list("a", "requests")),
      }),
      { wrapper: Wrapper }
    );

    await waitFor(() => expect(result.current.list.isSuccess).toBeTruthy());

    await act(async () => {
      await result.current.decision.submit("accept");
    });

    expect(onDecisionResolved).toHaveBeenCalledExactlyOnceWith("accepted");
    await waitFor(() => expect(result.current.list.isError).toBeTruthy());
    expect(result.current.decision.isResolved).toBeTruthy();
    expect(result.current.decision.needsCheck).toBeFalsy();
  });
});
