// @vitest-environment node
import { client, configureApiClient } from "@roadvant/api-client";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { openTestDatabase } from "./storage/tracking-sqlite.test-utils";
import { TrackingStore } from "./storage/tracking-store";
import type { LocalTrackingSession } from "./storage/tracking-store-schema";
import { TrackingCollection } from "./tracking-collection";
import type { TrackingOwner } from "./tracking-collection";

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Native UUID boundary.
vi.mock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));

const accountId = "10000000-0000-4000-8000-000000000001";
const requestId = "40000000-0000-4000-8000-000000000001";
const now = Date.parse("2026-10-30T10:00:00.000Z");

const fix = {
  timestamp: now,
  coords: { latitude: 42, longitude: 21, accuracy: 9 },
};

/** A promise for a `void` native or network step that the test settles explicitly. */
function deferred() {
  // oxlint-disable-next-line typescript/no-invalid-void-type -- Settles mocks typed `() => Promise<void>`.
  return Promise.withResolvers<void>();
}

describe("explicit tracking collection", () => {
  let owner: TrackingOwner | null;
  let sqlite: ReturnType<typeof openTestDatabase>;
  let store: TrackingStore;
  let collection: TrackingCollection;

  const native = {
    requestPermissions: vi.fn<() => Promise<void>>(),
    start: vi.fn<() => Promise<void>>(),
    stop: vi.fn<() => Promise<void>>(),
  };

  type SentRequest = {
    url: string;
    body: { sessionId?: string; installationId?: string; commandId?: string };
  };
  const requests: SentRequest[] = [];
  // The locally retained session as each start request leaves the device.
  const sessionsAtStartRequest: (LocalTrackingSession | null)[] = [];

  // Installs the production ApiError normalization the collection relies on.
  beforeAll(() => configureApiClient({ baseUrl: "https://api.test" }));

  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    owner = { accountId };
    sqlite = openTestDatabase();
    store = new TrackingStore(sqlite.db);
    vi.resetAllMocks();
    vi.mocked(Date.now).mockReturnValue(now);
    native.requestPermissions.mockResolvedValue();
    native.start.mockResolvedValue();
    native.stop.mockResolvedValue();
    requests.length = 0;
    sessionsAtStartRequest.length = 0;
    collection = new TrackingCollection(store, () => owner, native);

    client.setConfig({
      fetch: async (input) => {
        if (!(input instanceof Request)) {
          throw new Error("Expected Request");
        }

        const body = await input.json();
        requests.push({ url: input.url, body });

        if (input.url.endsWith("/stop")) {
          return Response.json({});
        }

        sessionsAtStartRequest.push(store.collectorSession());

        return Response.json({
          id: body.sessionId,
          requestId,
          installationId: body.installationId,
          clientStartedAt: body.clientStartedAt,
          serverStartedAt: "2026-10-30T10:00:00.500Z",
          endedAt: null,
          clientStoppedAt: null,
          endReason: null,
        });
      },
    });
  });

  afterEach(() => {
    sqlite.close();
    vi.restoreAllMocks();
  });

  it("persists the server reference and only enables callbacks after native registration succeeds", async () => {
    const registration = deferred();
    native.start.mockReturnValue(registration.promise);
    const starting = collection.startTracking(requestId);
    await vi.waitFor(() => expect(native.start).toHaveBeenCalledWith());
    store.saveLocations([fix], now);

    expect(
      store.listPoints({
        accountId,
        sessionId: store.collectorSession()?.id ?? "",
      })
    ).toStrictEqual([]);

    registration.resolve();
    const session = await starting;

    expect(session).toMatchObject({
      collecting: true,
      serverStartedAt: now + 500,
    });

    store.saveLocations([fix], now);

    expect(store.listPoints({ accountId, sessionId: session.id })).toHaveLength(
      1
    );

    expect(requests[0]?.url).toBe(
      `https://api.test/api/v1/driver/deliveries/${requestId}/tracking-sessions`
    );

    expect(sessionsAtStartRequest).toMatchObject([
      { id: session.id, collecting: false, serverStartedAt: null },
    ]);
  });

  it("does not contact the server after permission denial", async () => {
    native.requestPermissions.mockRejectedValue(new Error("permission denied"));

    await expect(collection.startTracking(requestId)).rejects.toThrow(
      "permission denied"
    );

    expect(requests).toStrictEqual([]);
    expect(store.collectorSession()).toBeNull();
  });

  it("persists stop before native teardown and retains offline stop identity and points", async () => {
    const session = await collection.startTracking(requestId);
    store.saveLocations([fix], now);

    let stoppedAtNativeTeardown: number | null | undefined;

    native.stop.mockImplementation(() => {
      stoppedAtNativeTeardown = store.getSession({
        accountId,
        sessionId: session.id,
      })?.stoppedAt;

      store.saveLocations([{ ...fix, timestamp: now + 60_000 }], now + 60_000);

      return Promise.resolve();
    });

    client.setConfig({ fetch: () => Promise.reject(new TypeError("offline")) });

    await expect(collection.stopTracking(session.id)).resolves.toMatchObject({
      nativeStop: "stopped",
      serverStop: "pending",
    });

    const stopped = store.getSession({ accountId, sessionId: session.id });

    expect(stopped).toMatchObject({
      collecting: false,
      stoppedAt: now,
      stopReason: "driver_stop",
      stopCommandId: expect.any(String),
      stopAcknowledged: false,
    });

    expect(stoppedAtNativeTeardown).toBe(now);

    expect(store.listPoints({ accountId, sessionId: session.id })).toHaveLength(
      1
    );

    await expect(collection.startTracking(requestId)).rejects.toThrow(
      "has not reached the server"
    );
  });

  it("closes partial startup locally and through the SDK without claiming recording", async () => {
    native.start.mockRejectedValue(new Error("partial registration"));

    await expect(collection.startTracking(requestId)).rejects.toThrow(
      "Recording could not start"
    );

    const stop = requests.find((request) => request.url.endsWith("/stop"));

    expect(stop?.body).toMatchObject({
      reason: "startup_failure",
      clientStoppedAt: "2026-10-30T10:00:00.000Z",
    });

    expect(native.stop).toHaveBeenCalledWith();
    expect(store.collectorSession()).toBeNull();
  });

  it("retains an uncertain start and blocks a replacement instead of inventing a session", async () => {
    client.setConfig({
      fetch: () => Promise.reject(new TypeError("lost response")),
    });

    await expect(collection.startTracking(requestId)).rejects.toThrow(
      "lost response"
    );

    const pending = store.unresolvedSession(accountId);

    expect(pending).toMatchObject({
      collecting: false,
      stoppedAt: now,
      stopReason: "startup_failure",
      stopAcknowledged: false,
    });

    await expect(collection.startTracking(requestId)).rejects.toThrow(
      "hasn't confirmed your last start"
    );

    expect(store.unresolvedSession(accountId)?.id).toBe(pending?.id);
  });

  it("never starts native collection after an account change during a server request", async () => {
    const response = Promise.withResolvers<Response>();
    const dispatched = deferred();

    client.setConfig({
      fetch: () => {
        dispatched.resolve();

        return response.promise;
      },
    });

    const starting = collection.startTracking(requestId);
    await dispatched.promise;
    const session = store.collectorSession();

    const nextAccountId = "10000000-0000-4000-8000-000000000002";
    owner = { accountId: nextAccountId };

    response.resolve(
      Response.json({
        id: session?.id,
        requestId,
        installationId: session?.installationId,
        clientStartedAt: "2026-10-30T10:00:00.000Z",
        serverStartedAt: "2026-10-30T10:00:00.500Z",
        endedAt: null,
        clientStoppedAt: null,
        endReason: null,
      })
    );

    await expect(starting).rejects.toThrow("account changed");
    expect(native.start).not.toHaveBeenCalled();

    expect(store.unresolvedSession(accountId)).toMatchObject({
      collecting: false,
      stopReason: "authentication_loss",
    });

    expect(
      store.getSession({
        accountId: nextAccountId,
        sessionId: session?.id ?? "",
      })
    ).toBeNull();
  });

  it("leaves a durable boundary when native stop fails and retries that same stop command", async () => {
    const session = await collection.startTracking(requestId);
    native.stop.mockRejectedValueOnce(new Error("native teardown failed"));

    await expect(collection.stopTracking(session.id)).resolves.toMatchObject({
      nativeStop: "failed",
      serverStop: "acknowledged",
    });

    const commandId = store.getSession({
      accountId,
      sessionId: session.id,
    })?.stopCommandId;

    expect(
      store.getSession({ accountId, sessionId: session.id })
    ).toMatchObject({
      collecting: false,
      warning: "native_failure",
    });

    await collection.stopTracking(session.id);

    expect(
      requests
        .filter((request) => request.url.endsWith("/stop"))
        .map((request) => request.body.commandId)
    ).toStrictEqual([commandId, commandId]);
  });

  it("discards a start the server refused so it never blocks the next start", async () => {
    client.setConfig({
      fetch: () =>
        Promise.resolve(
          Response.json({ message: "Delivery not found" }, { status: 404 })
        ),
    });

    await expect(collection.startTracking(requestId)).rejects.toThrow(
      "Delivery not found"
    );

    expect(store.collectorSession()).toBeNull();
    expect(native.start).not.toHaveBeenCalled();
  });

  it("tears down native collection when a stop commits while registration is pending", async () => {
    const registration = deferred();
    native.start.mockReturnValue(registration.promise);
    const starting = collection.startTracking(requestId);
    await vi.waitFor(() => expect(native.start).toHaveBeenCalledWith());
    const session = store.collectorSession();
    await collection.stopTracking(session?.id ?? "");
    registration.resolve();
    await expect(starting).rejects.toThrow("no longer starting");
    expect(native.stop).toHaveBeenCalledTimes(2);

    expect(
      store.getSession({ accountId, sessionId: session?.id ?? "" })
    ).toMatchObject({
      collecting: false,
      stopReason: "driver_stop",
      stopAcknowledged: true,
    });

    store.saveLocations([fix], now);

    expect(
      store.listPoints({ accountId, sessionId: session?.id ?? "" })
    ).toStrictEqual([]);
  });
});
