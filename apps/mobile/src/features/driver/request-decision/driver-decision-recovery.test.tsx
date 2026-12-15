import { client, configureApiClient } from "@roadvant/api-client";
import type { DriverRequestDetailResponseDtoOutput } from "@roadvant/api-client";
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

describe("driver decision recovery", () => {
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

  it("requires a successful state check after a lost response and recovers committed acceptance without another POST", async () => {
    let committed = false;
    let failCheck = false;

    respondToRequest = (request) => {
      if (request.method === "POST") {
        committed = true;

        return Promise.reject(new TypeError("connection lost"));
      }

      if (failCheck) {
        return Promise.reject(new TypeError("still offline"));
      }

      return Promise.resolve(
        Response.json(
          committed
            ? {
                ...pendingRequest,
                state: "accepted",
                startedAt: null,
                delivery: { ...pendingRequest.delivery, status: "active" },
              }
            : pendingRequest
        )
      );
    };

    const { result } = renderHook(useDecision, { wrapper: Wrapper });

    await act(async () => {
      await result.current.submit("accept");
    });

    expect(result.current.needsCheck).toBeTruthy();

    await act(async () => {
      await result.current.submit("accept");
    });

    expect(
      requests.filter((request) => request.method === "POST")
    ).toHaveLength(1);

    failCheck = true;

    await act(async () => {
      await result.current.checkStatus();
    });

    expect(result.current.needsCheck).toBeTruthy();
    failCheck = false;

    await act(async () => {
      await result.current.checkStatus();
    });

    expect(onDecisionResolved).toHaveBeenCalledExactlyOnceWith("accepted");

    expect(
      requests.filter((request) => request.method === "POST")
    ).toHaveLength(1);
  });

  it("allows an explicit new decision after checking an uncommitted failure", async () => {
    let fail = true;

    respondToRequest = (request) => {
      if (request.method === "POST") {
        if (fail) {
          return Promise.reject(new TypeError("connection lost"));
        }

        return Promise.resolve(Response.json({ state: "declined" }));
      }

      return Promise.resolve(Response.json(pendingRequest));
    };

    const { result } = renderHook(useDecision, { wrapper: Wrapper });

    await act(async () => {
      await result.current.submit("decline");
    });

    await act(async () => {
      await result.current.checkStatus();
    });

    expect(result.current.needsCheck).toBeFalsy();
    expect(onDecisionResolved).not.toHaveBeenCalled();
    fail = false;

    await act(async () => {
      await result.current.submit("decline");
    });

    expect(onDecisionResolved).toHaveBeenCalledExactlyOnceWith("declined");
  });

  it("blocks duplicate status checks and decisions until reconciliation finishes", async () => {
    const statusResponse = Promise.withResolvers<Response>();
    let checkingStatus = false;

    respondToRequest = (request) => {
      if (request.method === "POST") {
        return Promise.reject(new TypeError("connection lost"));
      }

      return checkingStatus
        ? statusResponse.promise
        : Promise.resolve(Response.json(pendingRequest));
    };

    const { result } = renderHook(useDecision, { wrapper: Wrapper });

    await act(async () => {
      await result.current.submit("accept");
    });

    checkingStatus = true;
    let statusCheck: Promise<void>;

    act(() => {
      statusCheck = result.current.checkStatus();
    });

    await waitFor(() => expect(requests).toHaveLength(3));

    await act(async () => {
      await result.current.checkStatus();
      await result.current.submit("decline");
    });

    expect(requests.map((request) => request.method)).toStrictEqual([
      "GET",
      "POST",
      "GET",
    ]);

    await act(async () => {
      statusResponse.resolve(Response.json(pendingRequest));
      await statusCheck;
    });

    expect(result.current.needsCheck).toBeFalsy();
    expect(result.current.isChecking).toBeFalsy();
  });

  it("revalidates conflicts and removes inaccessible detail", async () => {
    let revoked = false;

    respondToRequest = (request) => {
      if (request.method === "POST") {
        revoked = true;

        return Promise.resolve(
          Response.json({ message: "changed" }, { status: 409 })
        );
      }

      return Promise.resolve(
        revoked
          ? Response.json({ message: "gone" }, { status: 404 })
          : Response.json(pendingRequest)
      );
    };

    const { result } = renderHook(useDecision, { wrapper: Wrapper });

    await act(async () => {
      await result.current.submit("accept");
    });

    expect(result.current.isUnavailable).toBeTruthy();

    expect(
      queryClient.getQueryData(driverKeys.detail("a", "requests", "r1"))
    ).toBeUndefined();

    expect(onDecisionResolved).not.toHaveBeenCalled();

    expect(requests.map((request) => request.method)).toStrictEqual([
      "GET",
      "POST",
      "GET",
    ]);
  });

  it.each(["read", "write"])(
    "evicts details on a direct %s 404 without retries",
    async (phase) => {
      queryClient.setQueryData(
        driverKeys.detail("a", "requests", "r1"),
        pendingRequest
      );

      respondToRequest = (request) =>
        Promise.resolve(
          phase === "read" || request.method === "POST"
            ? Response.json({ message: "gone" }, { status: 404 })
            : Response.json(pendingRequest)
        );

      const { result } = renderHook(useDecision, { wrapper: Wrapper });

      await act(async () => {
        await result.current.submit("decline");
      });

      expect(result.current.isUnavailable).toBeTruthy();

      expect(
        queryClient.getQueryData(driverKeys.detail("a", "requests", "r1"))
      ).toBeUndefined();

      expect(requests).toHaveLength(phase === "read" ? 1 : 2);
      expect(onDecisionResolved).not.toHaveBeenCalled();
    }
  );
});
