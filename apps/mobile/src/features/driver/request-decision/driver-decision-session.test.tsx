import { client, configureApiClient } from "@roadvant/api-client";
import type {
  DriverRequestDetailResponseDtoOutput,
  DriverRequestListResponseDtoOutput,
} from "@roadvant/api-client";
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createQueryClient } from "@/lib/tanstack-query/query-client";

import { driverKeys } from "../driver.keys";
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

describe("driver decision session ownership", () => {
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

  it.each(["read", "write"])(
    "ignores a late %s after session replacement",
    async (phase) => {
      const response = Promise.withResolvers<Response>();

      respondToRequest = (request) =>
        phase === "read" || request.method === "POST"
          ? response.promise
          : Promise.resolve(Response.json(pendingRequest));

      const { result } = renderHook(useDecision, { wrapper: Wrapper });
      let submission: Promise<void>;

      act(() => {
        submission = result.current.submit("accept");
      });

      await waitFor(() =>
        expect(requests).toHaveLength(phase === "read" ? 1 : 2)
      );

      auth.data = {
        session: { id: "session-b" },
        user: { id: "a", emailVerified: true },
      };

      await act(async () => {
        response.resolve(
          Response.json(
            phase === "read" ? pendingRequest : { state: "accepted" }
          )
        );

        await submission;
      });

      expect(onDecisionResolved).not.toHaveBeenCalled();

      expect(
        requests.filter((request) => request.method === "POST")
      ).toHaveLength(phase === "read" ? 0 : 1);
    }
  );

  it("refuses a confirmation after email verification is withdrawn", async () => {
    const { result } = renderHook(useDecision, { wrapper: Wrapper });
    auth.data.user.emailVerified = false;

    await act(async () => {
      await result.current.submit("accept");
    });

    expect(requests).toHaveLength(0);
    expect(onDecisionResolved).not.toHaveBeenCalled();
  });

  it("does not navigate an unmounted screen after a successful write", async () => {
    const response = Promise.withResolvers<Response>();

    respondToRequest = (request) =>
      request.method === "POST"
        ? response.promise
        : Promise.resolve(Response.json(pendingRequest));

    queryClient.setQueryData(driverKeys.infiniteList("a", "active", 20), {
      pages: [{ ...cachedList, data: [] }],
      pageParams: [1],
    });

    const { result, unmount } = renderHook(useDecision, { wrapper: Wrapper });
    let submission: Promise<void>;

    act(() => {
      submission = result.current.submit("accept");
    });

    await waitFor(() => expect(requests).toHaveLength(2));
    unmount();

    await act(async () => {
      response.resolve(Response.json({ state: "accepted" }));
      await submission;
    });

    expect(onDecisionResolved).not.toHaveBeenCalled();

    expect(
      queryClient.getQueryState(driverKeys.infiniteList("a", "active", 20))
        ?.isInvalidated
    ).toBeTruthy();
  });

  it("invalidates visible work after an ambiguous write even if its screen unmounted", async () => {
    const response = Promise.withResolvers<Response>();

    respondToRequest = (request) =>
      request.method === "POST"
        ? response.promise
        : Promise.resolve(Response.json(pendingRequest));

    queryClient.setQueryData(driverKeys.infiniteList("a", "requests", 20), {
      pages: [cachedList],
      pageParams: [1],
    });

    queryClient.setQueryData(driverKeys.infiniteList("a", "active", 20), {
      pages: [{ ...cachedList, data: [] }],
      pageParams: [1],
    });

    const { result, unmount } = renderHook(useDecision, { wrapper: Wrapper });
    let submission: Promise<void>;

    act(() => {
      submission = result.current.submit("accept");
    });

    await waitFor(() => expect(requests).toHaveLength(2));
    unmount();

    await act(async () => {
      response.reject(new TypeError("response lost"));
      await submission;
    });

    expect(onDecisionResolved).not.toHaveBeenCalled();

    expect(
      queryClient.getQueryState(driverKeys.infiniteList("a", "requests", 20))
        ?.isInvalidated
    ).toBeTruthy();

    expect(
      queryClient.getQueryState(driverKeys.infiniteList("a", "active", 20))
        ?.isInvalidated
    ).toBeTruthy();

    expect(
      queryClient.getQueryState(driverKeys.detail("a", "requests", "r1"))
        ?.isInvalidated
    ).toBeTruthy();
  });
});
