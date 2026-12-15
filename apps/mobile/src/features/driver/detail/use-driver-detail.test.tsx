import { client, configureApiClient } from "@roadvant/api-client";
import type { DriverRequestDetailResponseDtoOutput } from "@roadvant/api-client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createQueryClient } from "@/lib/tanstack-query/query-client";

import { driverQueries } from "../driver.queries";
import { useDriverDetail } from "./use-driver-detail";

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
    url.pathname !== "/api/v1/driver/deliveries/request-1"
  ) {
    unexpectedRequests.push(`${request.method} ${request.url}`);

    throw new Error("Unexpected driver read request");
  }
}

describe("driver detail availability", () => {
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

  it("removes cached detail after a 404 and never retries unavailable reads", async () => {
    let missing = false;
    let missingCalls = 0;

    client.setConfig({
      fetch: (input) => {
        verifyRequest(new Request(input));

        if (missing) {
          missingCalls += 1;

          return Promise.resolve(
            Response.json({ message: "Not found" }, { status: 404 })
          );
        }

        return Promise.resolve(
          Response.json({
            id: "request-1",
            email: "driver@example.com",
            state: "accepted",
            startedAt: null,
            delivery: {
              id: "delivery-1",
              loadNumber: "load-1",
              status: "active",
            },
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
          } satisfies DriverRequestDetailResponseDtoOutput)
        );
      },
    });

    const { result } = renderHook(
      () => useDriverDetail("a", "deliveries", "request-1", true),
      { wrapper: Wrapper }
    );

    await waitFor(() => expect(result.current.data?.id).toBe("request-1"));
    missing = true;

    await act(async () => {
      await result.current.refetch();
    });

    await waitFor(() => expect(result.current.isUnavailable).toBeTruthy());
    expect(result.current.data).toBeUndefined();

    expect(
      queryClient.getQueryData(
        driverQueries.detail("a", "deliveries", "request-1").queryKey
      )
    ).toBeUndefined();

    expect(missingCalls).toBe(1);
  });
});
