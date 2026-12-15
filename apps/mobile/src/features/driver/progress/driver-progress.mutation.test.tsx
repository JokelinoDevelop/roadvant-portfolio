/// <reference types="node" />
import { client, configureApiClient } from "@roadvant/api-client";
import type { DriverDeliveryDetailResponseDtoOutput } from "@roadvant/api-client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createQueryClient } from "@/lib/tanstack-query/query-client";

import { driverKeys } from "../driver.keys";
import { ProgressCommandStore } from "../tracking/storage/progress-command-store";
import { openTestDatabase } from "../tracking/storage/tracking-sqlite.test-utils";
import { useDriverProgress } from "./driver-progress.mutation";
import { forgetAppliedProgressCommands } from "./forget-applied-progress-commands";

const auth = vi.hoisted(() => ({
  data: { session: { id: "session-a" }, user: { id: "a" } },
}));

const device: { commands: ProgressCommandStore | null } = vi.hoisted(() => ({
  commands: null,
}));

const stopOwnTracking = vi.hoisted(() =>
  vi.fn<(accountId: string, requestId: string) => Promise<void>>()
);

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Authentication is an external native boundary.
vi.mock("@/lib/auth-client", () => ({
  authClient: { $store: { atoms: { session: { get: () => auth } } } },
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Device SQLite is replaced by the same store on node:sqlite.
vi.mock("../tracking/storage/tracking-database", () => ({
  progressCommandStore: () => Promise.resolve(device.commands),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Native location collection is an external boundary.
vi.mock("./stop-own-tracking", () => ({ stopOwnTracking }));

// SAFETY: the hook only calls Toast.show; the package ships untranspiled JSX that jsdom cannot load.
vi.mock(
  import("react-native-toast-message"),
  () => ({ default: { show: vi.fn<() => void>() } }) as never
);

vi.mock(import("expo-crypto"), () => ({
  randomUUID: () => crypto.randomUUID(),
}));

const detail = {
  id: "r1",
  email: "driver@example.com",
  state: "accepted",
  startedAt: "2026-11-10T08:00:00.000Z",
  delivery: { id: "d1", loadNumber: "100", status: "active" },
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
} satisfies DriverDeliveryDetailResponseDtoOutput;

const detailKey = driverKeys.detail("a", "deliveries", "r1");
const initialClientConfig = client.getConfig();

let queryClient: ReturnType<typeof createQueryClient>;
let closeDatabase: () => void;
let sent: { endpoint: string; commandId: string }[];
let respond: (endpoint: string) => Promise<Response>;
const onReleased = vi.fn<() => void>();

function Wrapper({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

function renderProgress() {
  return renderHook(() => useDriverProgress("a", "r1", onReleased), {
    wrapper: Wrapper,
  });
}

describe("driver progress commands", () => {
  beforeEach(() => {
    queryClient = createQueryClient();
    queryClient.setQueryData(detailKey, detail);
    sent = [];
    onReleased.mockReset();
    stopOwnTracking.mockReset().mockResolvedValue();
    auth.data = { session: { id: "session-a" }, user: { id: "a" } };

    const database = openTestDatabase();
    device.commands = new ProgressCommandStore(database.db);
    closeDatabase = database.close;

    respond = () =>
      Promise.resolve(Response.json({ requestId: "r1", deliveryId: "d1" }));

    configureApiClient({ baseUrl: "https://api.test" });

    client.setConfig({
      fetch: async (input) => {
        const request = new Request(input);
        const endpoint = `${request.method} ${new URL(request.url).pathname}`;

        if (request.method === "POST") {
          const body: { commandId: string } = await request.json();
          sent.push({ endpoint, commandId: body.commandId });
        }

        return respond(endpoint);
      },
    });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    closeDatabase();

    client.setConfig({
      ...initialClientConfig,
      fetch: initialClientConfig.fetch,
    });
  });

  it("records arrival for the chosen stop and refreshes the delivery", async () => {
    const { result } = renderProgress();

    await act(() =>
      result.current.mutateAsync({ action: "arrival", stopId: "s1" })
    );

    expect(sent.map(({ endpoint }) => endpoint)).toStrictEqual([
      "POST /api/v1/driver/deliveries/r1/stops/s1/arrival",
    ]);

    expect(queryClient.getQueryState(detailKey)?.isInvalidated).toBeTruthy();
    expect(stopOwnTracking).not.toHaveBeenCalled();
  });

  it("replays a cancellation whose response was lost instead of sending a new one", async () => {
    respond = () => Promise.reject(new TypeError("Network request failed"));
    const { result } = renderProgress();

    await act(async () => {
      await result.current
        .mutateAsync({ action: "cancel", stopId: null })
        .catch(() => {});
    });

    expect({
      released: onReleased.mock.calls.length,
      cached: queryClient.getQueryData(detailKey),
    }).toStrictEqual({ released: 0, cached: detail });

    respond = () =>
      Promise.resolve(Response.json({ requestId: "r1", deliveryId: "d1" }));

    await act(() =>
      result.current.mutateAsync({ action: "cancel", stopId: null })
    );

    const [first, retry] = sent;

    expect({
      attempts: sent.length,
      replayed: retry?.commandId === first?.commandId,
    }).toStrictEqual({
      attempts: 2,
      replayed: true,
    });

    expect(stopOwnTracking).toHaveBeenCalledExactlyOnceWith("a", "r1");
    expect(onReleased).toHaveBeenCalledOnce();
    expect(queryClient.getQueryData(detailKey)).toBeUndefined();
  });

  it("keeps the delivery when completion is refused and issues a fresh command next time", async () => {
    respond = () =>
      Promise.resolve(
        Response.json(
          { message: "Every stop must be departed" },
          { status: 409 }
        )
      );

    const { result } = renderProgress();

    for (let attempt = 0; attempt < 2; attempt += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Attempts must run one after another.
      await act(async () => {
        await result.current
          .mutateAsync({ action: "complete", stopId: null })
          .catch(() => {});
      });
    }

    const [first, second] = sent;
    expect(second?.commandId).not.toBe(first?.commandId);
    expect(queryClient.getQueryData(detailKey)).toStrictEqual(detail);
    // A refused completion must leave this phone recording.
    expect(stopOwnTracking).not.toHaveBeenCalled();
  });

  it("records a repeat arrival after a broker correction instead of replaying the old one", async () => {
    respond = () => Promise.reject(new TypeError("Network request failed"));
    const { result } = renderProgress();

    await act(async () => {
      await result.current
        .mutateAsync({ action: "arrival", stopId: "s1" })
        .catch(() => {});
    });

    // The lost arrival had committed: the refreshed detail shows it.
    const arrivedStop = {
      id: "s1",
      position: 0,
      type: "pickup" as const,
      locationName: null,
      street: null,
      city: null,
      region: null,
      postalCode: null,
      country: null,
      timeZone: "UTC",
      appointmentStart: null,
      appointmentEnd: null,
      instructions: null,
      coordinates: null,
      arrivedAt: "2026-11-10T09:00:00.000Z",
      departedAt: null,
      arrivalSource: null,
      departureSource: null,
    };

    await forgetAppliedProgressCommands("a", {
      ...detail,
      stops: [arrivedStop],
    });

    respond = () =>
      Promise.resolve(Response.json({ requestId: "r1", deliveryId: "d1" }));

    await act(() =>
      result.current.mutateAsync({ action: "arrival", stopId: "s1" })
    );

    const [lost, repeat] = sent;
    expect(repeat?.commandId).not.toBe(lost?.commandId);
  });

  it("ignores a late answer after the account changed", async () => {
    const answer = Promise.withResolvers<Response>();
    respond = () => answer.promise;

    const { result } = renderProgress();

    act(() => {
      result.current.mutate({ action: "cancel", stopId: null });
    });

    await waitFor(() => expect(sent).toHaveLength(1));
    auth.data = { session: { id: "session-b" }, user: { id: "b" } };

    await act(async () => {
      answer.resolve(Response.json({ requestId: "r1", deliveryId: "d1" }));
      await waitFor(() => expect(result.current.isSuccess).toBeTruthy());
    });

    expect(onReleased).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(detailKey)).toStrictEqual(detail);
  });
});
