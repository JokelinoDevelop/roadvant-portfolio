import { client, configureApiClient } from "@roadvant/api-client";
import type { DriverRequestListResponseDtoOutput } from "@roadvant/api-client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createQueryClient } from "@/lib/tanstack-query/query-client";

import { driverKeys } from "../driver.keys";
import { useMarkRequestSeen } from "./mark-request-seen.mutation";

const userId = "driver-1";

function requestRow(id: string) {
  return {
    id,
    email: "driver@example.com",
    state: "pending" as const,
    startedAt: null,
    deliveryId: `delivery-${id}`,
    loadNumber: id,
    deliveryStatus: "awaiting_driver" as const,
    completedAt: null,
    pickup: null,
    dropoff: null,
    brokerName: "Cedar Ridge",
    carrierName: null,
    truckNumber: null,
    trailerNumber: null,
    rateCents: null,
    sentAt: "2026-11-10T08:00:00.000Z",
    expiresAt: null,
    drivingDistanceMeters: null,
    ratePerMileCents: null,
    equipmentType: null,
    trailerLengthFt: null,
    weightLb: null,
    palletCount: null,
    isUnseen: true,
    pickupDistanceMeters: null,
    stopProgress: { total: 0, departed: 0, next: null },
    tracking: null,
  };
}

const listPage: DriverRequestListResponseDtoOutput = {
  data: [requestRow("opened"), requestRow("other")],
  meta: { page: 1, pageCount: 1, pageSize: 20, total: 2 },
};

const listKey = driverKeys.infiniteList(userId, "requests", 20);
const initialClientConfig = client.getConfig();

let queryClient: ReturnType<typeof createQueryClient>;

function unseenIds() {
  const lists = queryClient.getQueryData<{
    pages: DriverRequestListResponseDtoOutput[];
  }>(listKey);

  return lists?.pages[0]?.data
    .filter((item) => item.isUnseen)
    .map((item) => item.id);
}

function renderSeenMutation() {
  return renderHook(() => useMarkRequestSeen(userId), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
}

// The unread dot must clear when a request is opened, and come back when the
// server did not record it, so the list never claims a request was seen.
describe(useMarkRequestSeen, () => {
  beforeEach(() => {
    queryClient = createQueryClient();
    configureApiClient({ baseUrl: "https://api.test" });
    queryClient.setQueryData(listKey, { pages: [listPage], pageParams: [1] });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    client.setConfig({ ...initialClientConfig });
  });

  it("clears only the opened request's unread dot", async () => {
    const paths: string[] = [];

    client.setConfig({
      fetch: (request) => {
        const incoming = new Request(request);
        paths.push(`${incoming.method} ${new URL(incoming.url).pathname}`);

        return Promise.resolve(
          Response.json({ seenAt: "2026-11-10T09:00:00.000Z" })
        );
      },
    });

    const { result } = renderSeenMutation();

    await act(() => result.current.mutateAsync("opened"));

    expect(paths).toStrictEqual(["POST /api/v1/driver/requests/opened/seen"]);
    expect(unseenIds()).toStrictEqual(["other"]);
  });

  it("restores the unread dot when the server rejects the call", async () => {
    client.setConfig({
      fetch: () =>
        Promise.resolve(
          Response.json(
            { message: "Driver request not found" },
            { status: 404 }
          )
        ),
    });

    const { result } = renderSeenMutation();

    await act(async () => {
      await expect(result.current.mutateAsync("opened")).rejects.toThrow(
        "Driver request not found"
      );
    });

    expect(unseenIds()).toStrictEqual(["opened", "other"]);
  });
});
