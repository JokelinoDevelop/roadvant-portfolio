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
import { TrackingSyncQueue } from "./storage/tracking-sync-queue";
import type { TrackingOwner } from "./tracking-collection";
import { START_COMMIT_GRACE_MS } from "./tracking-server-session";
import { TrackingSync } from "./tracking-sync";

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Native UUID boundary.
vi.mock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));

const accountId = "10000000-0000-4000-8000-000000000001";
const otherAccountId = "10000000-0000-4000-8000-000000000002";
const installationId = "30000000-0000-4000-8000-000000000001";
const requestId = "40000000-0000-4000-8000-000000000001";
const now = Date.parse("2026-11-09T10:00:00.000Z");
const minute = 60_000;

type SentRequest = {
  method: string;
  url: string;
  body: {
    commandId?: string;
    reason?: string;
    points?: { sequence: number; clientCapturedAt: string }[];
  };
};

type ServerReply = (request: SentRequest) => Response | Promise<Response>;

/** How the fake server answers each tracking endpoint. */
type ServerReplies = {
  points: ServerReply;
  stop: ServerReply;
  /** `DriverTracking.get`, the reconciliation read. */
  session: ServerReply;
};

function sessionId(index: number) {
  return `20000000-0000-4000-8000-00000000000${index}`;
}

/** A `DriverTracking.get` answer for a session that is open, or ended at `endedAt`. */
function serverSession(id: string, endedAt: string | null = null) {
  return () =>
    Response.json({
      id,
      requestId,
      installationId,
      serverStartedAt: "2026-11-09T10:00:00.000Z",
      clientStartedAt: "2026-11-09T10:00:00.000Z",
      endedAt,
      clientStoppedAt: null,
      endReason: endedAt ? "broker_action" : null,
    });
}

function notFound() {
  return Response.json({ message: "Not found" }, { status: 404 });
}

function acknowledgeAll({ body }: SentRequest) {
  return Response.json({
    acknowledged: body.points?.map(({ sequence }) => sequence) ?? [],
    rejected: [],
  });
}

describe("tracking sync", () => {
  let owner: TrackingOwner | null;
  let sqlite: ReturnType<typeof openTestDatabase>;
  let store: TrackingStore;
  let queue: TrackingSyncQueue;
  let sync: TrackingSync;
  let reply: ServerReplies;
  const requests: SentRequest[] = [];
  const native = { stop: vi.fn<() => Promise<void>>() };

  /** A server-confirmed session that saved `pointCount` fixes one minute apart. */
  function recordSession(
    id: string,
    pointCount: number,
    sessionAccountId = accountId
  ): TrackingSessionKey {
    const key = { accountId: sessionAccountId, sessionId: id };

    store.beginStart({
      id,
      accountId: sessionAccountId,
      installationId,
      requestId,
      clientStartedAt: now,
    });

    store.confirmStart(key, now);
    store.enableCollection(key);

    const fixes = Array.from({ length: pointCount }, (_, index) => ({
      timestamp: now + index * minute,
      coords: { latitude: 42, longitude: 21, accuracy: 9 },
    }));

    store.saveLocations(fixes, now + pointCount * minute);

    return key;
  }

  function stopLocally(key: TrackingSessionKey, commandId: string) {
    store.stop(key, { reason: "driver_stop", stoppedAt: now, commandId });
  }

  beforeAll(() => configureApiClient({ baseUrl: "https://api.test" }));

  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    owner = { accountId };
    sqlite = openTestDatabase();
    store = new TrackingStore(sqlite.db);
    queue = new TrackingSyncQueue(sqlite.db);
    native.stop.mockReset().mockResolvedValue();
    sync = new TrackingSync(store, queue, () => owner, native);
    requests.length = 0;

    reply = {
      points: acknowledgeAll,
      stop: () => Response.json({}),
      session: notFound,
    };

    client.setConfig({
      fetch: async (input) => {
        if (!(input instanceof Request)) {
          throw new Error("Expected Request");
        }

        const sent = {
          method: input.method,
          url: input.url,
          body: input.method === "GET" ? {} : await input.json(),
        };

        requests.push(sent);

        let response: Response | Promise<Response>;

        if (input.method === "GET") {
          response = reply.session(sent);
        } else if (input.url.endsWith("/stop")) {
          response = reply.stop(sent);
        } else {
          response = reply.points(sent);
        }

        // Like a real transport, an aborted request rejects even if the server never answers.
        const aborted = Promise.withResolvers<never>();

        input.signal.addEventListener("abort", () =>
          aborted.reject(input.signal.reason)
        );

        return Promise.race([response, aborted.promise]);
      },
    });
  });

  afterEach(() => {
    sqlite.close();
    vi.restoreAllMocks();
  });

  it("uploads retained points in batches of at most 500 and keeps none once acknowledged", async () => {
    const key = recordSession(sessionId(1), 501);

    await expect(sync.sync()).resolves.toBe("synced");

    expect(requests.map(({ body }) => body.points?.length)).toStrictEqual([
      500, 1,
    ]);

    expect(requests[0]?.body.points?.[0]).toStrictEqual({
      sequence: 0,
      clientCapturedAt: "2026-11-09T10:00:00.000Z",
      latitude: 42,
      longitude: 21,
      accuracy: 9,
    });

    expect(store.listPoints(key)).toStrictEqual([]);
  });

  it("deletes permanently rejected points, counts them, and keeps unresolved ones", async () => {
    const key = recordSession(sessionId(1), 3);

    reply.points = () =>
      Response.json({
        acknowledged: [0],
        rejected: [{ index: 1, sequence: 1, code: "invalid_point" }],
      });

    await sync.sync();

    expect(store.listPoints(key).map(({ sequence }) => sequence)).toStrictEqual(
      [2]
    );

    expect(store.getSession(key)?.rejectedPoints).toBe(1);
  });

  it("retains points after a transient failure and waits out the retry delay unless retried now", async () => {
    const key = recordSession(sessionId(1), 2);
    reply.points = () => new Response(null, { status: 502 });

    await expect(sync.sync()).resolves.toBe("deferred");
    expect(store.listPoints(key)).toHaveLength(2);

    await expect(sync.sync()).resolves.toBe("skipped");
    expect(requests).toHaveLength(1);

    reply.points = acknowledgeAll;
    await sync.syncNow();

    expect(store.listPoints(key)).toStrictEqual([]);
  });

  it("sends a pending stop with its original command before uploading, freeing the device for a new start", async () => {
    const commandId = "50000000-0000-4000-8000-000000000001";
    const key = recordSession(sessionId(1), 1);
    stopLocally(key, commandId);

    await expect(sync.sync()).resolves.toBe("synced");

    expect(requests.map(({ url }) => url.split("/").at(-1))).toStrictEqual([
      "stop",
      "points",
    ]);

    expect(requests[0]?.body.commandId).toBe(commandId);
    expect(store.getSession(key)?.stopAcknowledged).toBeTruthy();
    expect(store.collectorSession()).toBeNull();
  });

  it("resolves the stop of a never-committed start only once a delayed commit is impossible", async () => {
    const neverCommitted = { accountId, sessionId: sessionId(1) };

    store.beginStart({
      id: neverCommitted.sessionId,
      accountId,
      installationId,
      requestId,
      clientStartedAt: now,
    });

    stopLocally(neverCommitted, "50000000-0000-4000-8000-000000000001");
    reply.stop = notFound;

    await expect(sync.sync()).resolves.toBe("deferred");
    expect(store.getSession(neverCommitted)?.stopAcknowledged).toBeFalsy();

    vi.mocked(Date.now).mockReturnValue(now + START_COMMIT_GRACE_MS);

    await expect(sync.syncNow()).resolves.toBe("synced");

    expect(store.getSession(neverCommitted)).toMatchObject({
      stopAcknowledged: true,
      warning: null,
    });
  });

  it("recovers the server session when a stop is permanently refused, so the next start is not blocked", async () => {
    const key = recordSession(sessionId(1), 0);
    stopLocally(key, "50000000-0000-4000-8000-000000000001");

    reply.stop = ({ body }) =>
      body.reason === "device_recovery"
        ? Response.json({})
        : Response.json(
            { message: "Local stop is outside the session time bounds" },
            { status: 400 }
          );

    reply.session = serverSession(key.sessionId);

    await expect(sync.sync()).resolves.toBe("synced");

    expect(requests.map(({ body }) => body.reason ?? null)).toStrictEqual([
      "driver_stop",
      null,
      "device_recovery",
    ]);

    expect(store.getSession(key)).toMatchObject({
      stopAcknowledged: true,
      warning: "stop_refused",
    });

    expect(store.unresolvedSession(accountId)).toBeNull();
  });

  it("keeps a stop queued after a transient failure instead of reconciling it", async () => {
    const key = recordSession(sessionId(1), 0);
    stopLocally(key, "50000000-0000-4000-8000-000000000001");
    reply.stop = () => new Response(null, { status: 503 });

    await expect(sync.sync()).resolves.toBe("deferred");

    expect(requests).toHaveLength(1);
    expect(store.getSession(key)?.stopAcknowledged).toBeFalsy();
  });

  it("counts a whole batch the server permanently refuses as rejected, without retrying it", async () => {
    const key = recordSession(sessionId(1), 2);

    reply.points = () =>
      Response.json(
        { message: "Upload requires the originating installation" },
        { status: 409 }
      );

    await expect(sync.sync()).resolves.toBe("synced");

    expect(store.listPoints(key)).toStrictEqual([]);
    expect(store.getSession(key)?.rejectedPoints).toBe(2);
  });

  it("stops recording once uploads reveal the server closed the session", async () => {
    const key = recordSession(sessionId(1), 2);

    reply.points = () =>
      Response.json({
        acknowledged: [0],
        rejected: [{ index: 1, sequence: 1, code: "after_cutoff" }],
      });

    reply.session = serverSession(key.sessionId, "2026-11-09T10:00:30.000Z");

    await sync.sync();

    expect(native.stop).toHaveBeenCalledOnce();

    expect(store.getSession(key)).toMatchObject({
      collecting: false,
      stopAcknowledged: true,
      stopReason: "remote_closure",
    });

    // Callbacks after the learned closure are not saved.
    store.saveLocations(
      [
        {
          timestamp: now + 10 * minute,
          coords: { latitude: 42, longitude: 21, accuracy: 9 },
        },
      ],
      now + 10 * minute
    );

    expect(store.listPoints(key)).toStrictEqual([]);
  });

  it("flushes only pending stops before a start, leaving the point backlog for later", async () => {
    const key = recordSession(sessionId(1), 3);
    stopLocally(key, "50000000-0000-4000-8000-000000000001");

    await expect(sync.flushStops()).resolves.toBe("synced");

    expect(requests.map(({ url }) => url.split("/").at(-1))).toStrictEqual([
      "stop",
    ]);

    expect(store.unresolvedSession(accountId)).toBeNull();
    expect(store.listPoints(key)).toHaveLength(3);
  });

  it("follows a stops-only flush with a full run when a full sync asks during it", async () => {
    const key = recordSession(sessionId(1), 2);
    stopLocally(key, "50000000-0000-4000-8000-000000000001");
    const stopReply = Promise.withResolvers<Response>();
    reply.stop = () => stopReply.promise;

    const flushing = sync.flushStops();
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    const fullSync = sync.syncNow();
    stopReply.resolve(Response.json({}));

    await expect(Promise.all([flushing, fullSync])).resolves.toStrictEqual([
      "synced",
      "synced",
    ]);

    expect(store.listPoints(key)).toStrictEqual([]);
  });

  it("keeps points when the account changes while their upload is refused", async () => {
    const key = recordSession(sessionId(1), 2);

    reply.points = () => {
      owner = { accountId: otherAccountId };

      return Response.json({ message: "Not found" }, { status: 404 });
    };

    await sync.sync();

    expect(store.listPoints(key)).toHaveLength(2);
    expect(store.getSession(key)?.rejectedPoints).toBe(0);
  });

  it("stops sending an account's work once another signs in mid-run, then serves the new account", async () => {
    const othersKey = recordSession(sessionId(1), 1, otherAccountId);
    stopLocally(othersKey, "50000000-0000-4000-8000-000000000001");
    store.acknowledgeStop(othersKey);
    const ownKey = recordSession(sessionId(2), 501);

    reply.points = (sent) => {
      owner = { accountId: otherAccountId };

      return acknowledgeAll(sent);
    };

    await sync.sync();

    expect(requests.map(({ url }) => url.split("/").at(-2))).toStrictEqual([
      ownKey.sessionId,
      othersKey.sessionId,
    ]);

    // The batch in flight at the switch stays queued: its response cannot be
    // attributed to the original account, and a retry is acknowledged idempotently.
    expect(store.listPoints(ownKey)).toHaveLength(501);
    expect(store.listPoints(othersKey)).toStrictEqual([]);
  });

  it("keeps uploading other sessions when one session's upload fails", async () => {
    const failingKey = recordSession(sessionId(1), 1);
    stopLocally(failingKey, "50000000-0000-4000-8000-000000000001");
    store.acknowledgeStop(failingKey);
    const healthyKey = recordSession(sessionId(2), 1);

    reply.points = (sent) =>
      sent.url.includes(failingKey.sessionId)
        ? new Response(null, { status: 502 })
        : acknowledgeAll(sent);

    await expect(sync.sync()).resolves.toBe("deferred");
    expect(store.listPoints(failingKey)).toHaveLength(1);
    expect(store.listPoints(healthyKey)).toStrictEqual([]);
  });

  it("reruns when a retry-now event arrives during a run that then fails", async () => {
    const key = recordSession(sessionId(1), 1);
    const failure = Promise.withResolvers<Response>();
    reply.points = () => failure.promise;

    const firstRun = sync.sync();
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    const reconnected = sync.syncNow();
    reply.points = acknowledgeAll;
    failure.resolve(new Response(null, { status: 502 }));

    await expect(Promise.all([firstRun, reconnected])).resolves.toStrictEqual([
      "synced",
      "synced",
    ]);

    expect(store.listPoints(key)).toStrictEqual([]);
  });

  it("aborts a stalled upload so later triggers are not blocked behind it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const key = recordSession(sessionId(1), 1);
    // The server never answers.
    reply.points = () => Promise.withResolvers<Response>().promise;

    const stalledRun = sync.sync();
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    await vi.advanceTimersByTimeAsync(30_000);

    await expect(stalledRun).resolves.toBe("deferred");
    vi.useRealTimers();
    expect(store.listPoints(key)).toHaveLength(1);
  });

  it("shares one run between concurrent triggers so no batch is sent twice", async () => {
    recordSession(sessionId(1), 2);

    const outcomes = await Promise.all([sync.sync(), sync.syncNow()]);

    expect(outcomes).toStrictEqual(["synced", "synced"]);
    expect(requests).toHaveLength(1);
  });

  it("does nothing while nobody is signed in", async () => {
    const key = recordSession(sessionId(1), 1);
    owner = null;

    await expect(sync.sync()).resolves.toBe("skipped");
    expect(requests).toStrictEqual([]);
    expect(store.listPoints(key)).toHaveLength(1);
  });
});
