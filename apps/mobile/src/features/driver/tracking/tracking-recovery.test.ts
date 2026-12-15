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
import type { TrackingSessionKey } from "./storage/tracking-store-schema";
import type { TrackingOwner } from "./tracking-collection";
import { TrackingRecovery } from "./tracking-recovery";
import { trackingSessionStatus } from "./tracking-session-status";

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Native UUID boundary.
vi.mock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));

const accountId = "10000000-0000-4000-8000-000000000001";
const otherAccountId = "10000000-0000-4000-8000-000000000002";
const sessionId = "20000000-0000-4000-8000-000000000001";
const installationId = "30000000-0000-4000-8000-000000000001";
const requestId = "40000000-0000-4000-8000-000000000001";
const now = Date.parse("2026-11-10T10:00:00.000Z");

type ServerAnswer = "open" | "ended" | "missing" | "offline";

function serverResponse(answer: ServerAnswer) {
  if (answer === "offline") {
    return Promise.reject(new TypeError("Network request failed"));
  }

  if (answer === "missing") {
    return Promise.resolve(
      Response.json({ message: "Not found" }, { status: 404 })
    );
  }

  return Promise.resolve(
    Response.json({
      id: sessionId,
      requestId,
      installationId,
      serverStartedAt: "2026-11-10T09:59:00.500Z",
      clientStartedAt: "2026-11-10T09:59:00.000Z",
      endedAt: answer === "ended" ? "2026-11-10T09:59:30.000Z" : null,
      clientStoppedAt: null,
      endReason: answer === "ended" ? "broker_action" : null,
    })
  );
}

describe("tracking recovery after interruptions", () => {
  let owner: TrackingOwner | null;
  let sqlite: ReturnType<typeof openTestDatabase>;
  let store: TrackingStore;
  let recovery: TrackingRecovery;
  let server: ServerAnswer;
  const requests: string[] = [];

  const native = {
    hasPermissions: vi.fn<() => Promise<boolean>>(),
    inspect: vi.fn<
      () => Promise<{
        available: boolean;
        defined: boolean;
        registered: boolean;
        locationStarted: boolean;
      }>
    >(),
    start: vi.fn<() => Promise<void>>(),
    stop: vi.fn<() => Promise<void>>(),
  };

  const key: TrackingSessionKey = { accountId, sessionId };

  function nativeCollecting(isCollecting: boolean) {
    native.inspect.mockResolvedValue({
      available: true,
      defined: true,
      registered: isCollecting,
      locationStarted: isCollecting,
    });
  }

  /** Persisted start intent, as the app leaves it if it dies during the start request. */
  function persistStartIntent(sessionAccountId = accountId) {
    store.beginStart({
      id: sessionId,
      accountId: sessionAccountId,
      installationId,
      requestId,
      clientStartedAt: now - 60_000,
    });
  }

  /** A session this phone was recording when the process died. */
  function recordingSession(sessionAccountId = accountId) {
    persistStartIntent(sessionAccountId);
    const sessionKey = { accountId: sessionAccountId, sessionId };
    store.confirmStart(sessionKey, now - 59_500);
    store.enableCollection(sessionKey);

    return sessionKey;
  }

  beforeAll(() => configureApiClient({ baseUrl: "https://api.test" }));

  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    owner = { accountId };
    sqlite = openTestDatabase();
    store = new TrackingStore(sqlite.db);
    server = "open";
    requests.length = 0;
    native.hasPermissions.mockReset().mockResolvedValue(true);
    native.start.mockReset().mockResolvedValue();
    native.stop.mockReset().mockResolvedValue();
    nativeCollecting(false);
    recovery = new TrackingRecovery(store, () => owner, native);

    client.setConfig({
      fetch: (input) => {
        if (!(input instanceof Request)) {
          throw new TypeError("Expected Request");
        }

        requests.push(`${input.method} ${new URL(input.url).pathname}`);

        return serverResponse(server);
      },
    });
  });

  afterEach(() => {
    sqlite.close();
    vi.restoreAllMocks();
  });

  it("closes a start interrupted before the request without recording, keeping its stop for sync", async () => {
    persistStartIntent();
    server = "missing";

    await recovery.recover();

    expect(store.getSession(key)).toMatchObject({
      collecting: false,
      stoppedAt: now,
      stopReason: "startup_failure",
      stopAcknowledged: false,
    });

    expect(native.start).not.toHaveBeenCalled();
  });

  it("adopts the server commit of a start whose response was lost, then closes it", async () => {
    persistStartIntent();

    await recovery.recover();

    expect(requests).toStrictEqual([
      `GET /api/v1/driver/tracking/sessions/${sessionId}`,
    ]);

    expect(store.getSession(key)).toMatchObject({
      serverStartedAt: Date.parse("2026-11-10T09:59:00.500Z"),
      collecting: false,
      stopReason: "startup_failure",
      stopAcknowledged: false,
    });

    expect(native.start).not.toHaveBeenCalled();
  });

  it("resolves a lost-response start the server already ended, with nothing left to send", async () => {
    persistStartIntent();
    server = "ended";

    await recovery.recover();

    expect(store.getSession(key)).toMatchObject({
      stopReason: "remote_closure",
      stopAcknowledged: true,
    });

    expect(store.unresolvedSession(accountId)).toBeNull();
  });

  it("leaves an interrupted start untouched while the server cannot be reached", async () => {
    persistStartIntent();
    server = "offline";

    await recovery.recover();

    expect(trackingSessionStatus(store.getSession(key) ?? never())).toBe(
      "starting"
    );
  });

  it("closes a start that died after the server response but before native registration", async () => {
    persistStartIntent();
    store.confirmStart(key, now - 59_500);

    await recovery.recover();

    expect(native.stop).toHaveBeenCalledOnce();
    expect(native.start).not.toHaveBeenCalled();
    expect(requests).toStrictEqual([]);

    expect(store.getSession(key)).toMatchObject({
      collecting: false,
      stopReason: "startup_failure",
    });
  });

  it("restores collection for a recording session whose process was killed", async () => {
    recordingSession();

    await recovery.recover();

    expect(native.start).toHaveBeenCalledOnce();

    expect(trackingSessionStatus(store.getSession(key) ?? never())).toBe(
      "recording"
    );
  });

  it("restores collection offline, since the session was authorized when it started", async () => {
    recordingSession();
    server = "offline";

    await recovery.recover();

    expect(native.start).toHaveBeenCalledOnce();
  });

  it("leaves a healthy collector alone", async () => {
    recordingSession();
    nativeCollecting(true);

    await recovery.recover();

    expect(native.start).not.toHaveBeenCalled();
    expect(store.getSession(key)?.stoppedAt).toBeNull();
  });

  it("does not restart collection when the driver stops while recovery is waiting on the server", async () => {
    recordingSession();
    const lookup = Promise.withResolvers<Response>();
    let isLookupSent = false;

    client.setConfig({
      fetch: () => {
        isLookupSent = true;

        return lookup.promise;
      },
    });

    const recovering = recovery.recover();
    await vi.waitFor(() => expect(isLookupSent).toBeTruthy());

    store.stop(key, {
      reason: "driver_stop",
      stoppedAt: now,
      commandId: "50000000-0000-4000-8000-000000000002",
    });

    lookup.reject(new TypeError("Network request failed"));
    await recovering;

    expect(native.start).not.toHaveBeenCalled();
  });

  it("stops native collection left running with no open session", async () => {
    nativeCollecting(true);

    await recovery.recover();

    expect(native.stop).toHaveBeenCalledOnce();
  });

  it("closes a lost collector with permission_loss when background location was revoked", async () => {
    recordingSession();
    native.hasPermissions.mockResolvedValue(false);

    await recovery.recover();

    expect(native.start).not.toHaveBeenCalled();

    expect(store.getSession(key)).toMatchObject({
      collecting: false,
      stopReason: "permission_loss",
      stopAcknowledged: false,
    });
  });

  it("closes a session whose fixes could not be saved instead of letting it derive recording", async () => {
    recordingSession();
    store.warnCollectorSession("storage_failure");

    await recovery.recover();

    expect(native.start).not.toHaveBeenCalled();

    expect(store.getSession(key)).toMatchObject({
      collecting: false,
      stopReason: "collection_failure",
    });
  });

  it("closes the session with a warning when native collection cannot restart", async () => {
    recordingSession();
    native.start.mockRejectedValue(new Error("foreground service refused"));

    await recovery.recover();

    expect(native.stop).toHaveBeenCalledOnce();

    expect(store.getSession(key)).toMatchObject({
      stopReason: "collection_failure",
      warning: "native_failure",
    });
  });

  it("stops recording once it learns the server closed the session", async () => {
    recordingSession();
    nativeCollecting(true);
    server = "ended";

    await recovery.recover();

    expect(native.stop).toHaveBeenCalledOnce();

    expect(store.getSession(key)).toMatchObject({
      collecting: false,
      stoppedAt: Date.parse("2026-11-10T09:59:30.000Z"),
      stopReason: "remote_closure",
      stopAcknowledged: true,
    });
  });

  it("does nothing on restart with a stopped session: no new session, no collector", async () => {
    recordingSession();

    store.stop(key, {
      reason: "driver_stop",
      stoppedAt: now - 1000,
      commandId: "50000000-0000-4000-8000-000000000001",
    });

    await recovery.recover();

    expect(native.start).not.toHaveBeenCalled();
    expect(requests).toStrictEqual([]);
    expect(store.collectorSession()).toBeNull();
  });

  it("stops another account's collector offline when someone else signs in", async () => {
    const othersKey = recordingSession(otherAccountId);
    server = "offline";

    await recovery.releaseForeignCollector();
    await recovery.recover();

    expect(native.stop).toHaveBeenCalledOnce();

    expect(store.getSession(othersKey)).toMatchObject({
      collecting: false,
      stopReason: "authentication_loss",
      stopAcknowledged: false,
    });

    // The new account sees none of it and is free to start.
    expect(store.unresolvedSession(accountId)).toBeNull();
    expect(store.collectorSession()).toBeNull();
  });

  it("stops the collector when the session is lost and nobody is signed in", async () => {
    recordingSession();
    owner = null;

    await recovery.releaseForeignCollector();

    expect(store.getSession(key)?.stopReason).toBe("authentication_loss");
    expect(requests).toStrictEqual([]);
  });
});

function never(): never {
  throw new Error("Expected a retained session");
}
