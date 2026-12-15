import { DriverTracking } from "@roadvant/api-client";
import { randomUUID } from "expo-crypto";

import type { TrackingStore } from "./storage/tracking-store";
import type {
  LocalTrackingSession,
  TrackingSessionKey,
} from "./storage/tracking-store-schema";
import type { TrackingSyncQueue } from "./storage/tracking-sync-queue";
import type { TrackingOwner } from "./tracking-collection";
import type { trackingNative } from "./tracking-native";
import { withRequestTimeout } from "./tracking-request-timeout";
import {
  fetchServerSession,
  isPermanentRefusal,
  isSafelyUncommitted,
} from "./tracking-server-session";
import { sendRecoveryStop, sendStopCommand } from "./tracking-stop-request";
import {
  TrackingStateError,
  TrackingStorageError,
  TrackingSyncError,
} from "./tracking.exceptions";

// The server accepts at most 500 points per upload.
const UPLOAD_BATCH_LIMIT = 500;
const FIRST_RETRY_DELAY_MS = 5000;
const MAX_RETRY_DELAY_MS = 5 * 60_000;

/**
 * - `synced`: every pending stop and point of the signed-in account reached the server.
 * - `deferred`: a transient failure left work queued; a retry delay is running.
 * - `skipped`: nobody is signed in, the account changed mid-run, or a retry delay is still running.
 */
export type TrackingSyncOutcome = "synced" | "deferred" | "skipped";

type UploadPoint = ReturnType<TrackingSyncQueue["uploadBatch"]>[number];
type TrackingNativeStop = Pick<typeof trackingNative, "stop">;

/** `all` sends stops and points; `stops` frees the server slot without waiting for a point backlog. */
type SyncScope = "all" | "stops";

/** Ends a run when the signed-in account changes, so nothing is sent under another account. */
class TrackingOwnerChangedError extends Error {
  constructor() {
    super("The signed-in account changed during tracking sync.");
    this.name = "TrackingOwnerChangedError";
  }
}

/**
 * Sends retained tracking work to the server through the generated SDK: pending
 * stop commands first (they release the server slot), then points in bounded
 * batches. Work leaves SQLite only after the server acknowledges or permanently
 * rejects it. Callers trigger runs on events; there is no timer.
 *
 * Permanent refusals (validation, conflict, unknown session) never block the
 * queue: a refused stop is reconciled through the session's server state, and a
 * refused batch is counted as rejected. Transient failures keep work queued.
 */
export class TrackingSync {
  readonly #store: TrackingStore;
  readonly #queue: TrackingSyncQueue;
  readonly #currentOwner: () => TrackingOwner | null;
  readonly #native: TrackingNativeStop;
  #inFlight: Promise<TrackingSyncOutcome> | null = null;
  #inFlightScope: SyncScope | null = null;
  // Set when a run cannot serve an event that arrived after it began; `all`
  // also upgrades a stops-only run, so a full-sync caller still gets points sent.
  #rerunScope: SyncScope | null = null;
  #consecutiveFailures = 0;
  #retryAt = 0;

  constructor(
    store: TrackingStore,
    queue: TrackingSyncQueue,
    currentOwner: () => TrackingOwner | null,
    native: TrackingNativeStop
  ) {
    this.#store = store;
    this.#queue = queue;
    this.#currentOwner = currentOwner;
    this.#native = native;
  }

  /** For frequent events such as location callbacks and app focus: honors the retry delay. */
  sync(): Promise<TrackingSyncOutcome> {
    if (!this.#inFlight && Date.now() < this.#retryAt) {
      return Promise.resolve("skipped");
    }

    return this.#run();
  }

  /** For events that make success likely (reconnection, sign-in, a driver action): skips the retry delay. */
  syncNow(): Promise<TrackingSyncOutcome> {
    this.#retryAt = 0;

    // A run already under way may have failed before this event (such as reconnection) happened.
    if (this.#inFlight) {
      this.#rerunScope = "all";
    }

    return this.#run();
  }

  /**
   * Before a start: sends only pending stops, ignoring the retry delay. A run
   * already under way sends its stops first, so waiting for it is enough.
   */
  flushStops(): Promise<TrackingSyncOutcome> {
    if (this.#inFlight) {
      return this.#inFlight;
    }

    this.#retryAt = 0;
    this.#inFlight = this.#drainUntilSettled("stops");

    return this.#inFlight;
  }

  /** Concurrent callers share one run, so a batch is never uploaded twice at once. */
  #run() {
    if (this.#inFlightScope === "stops") {
      // A stops-only run would skip this caller's points: follow it with a full run.
      this.#rerunScope = "all";
    }

    this.#inFlight ??= this.#drainUntilSettled("all");

    return this.#inFlight;
  }

  /** Callers receive the outcome of the last run, after every requested rerun. */
  async #drainUntilSettled(firstScope: SyncScope) {
    try {
      let scope = firstScope;
      this.#inFlightScope = scope;
      let outcome = await this.#drain(scope);

      while (this.#rerunScope) {
        scope = this.#rerunScope;
        this.#rerunScope = null;
        this.#inFlightScope = scope;
        // oxlint-disable-next-line no-await-in-loop -- Each rerun starts after the previous one settles.
        outcome = await this.#drain(scope);
      }

      return outcome;
    } finally {
      this.#inFlight = null;
      this.#inFlightScope = null;
    }
  }

  async #drain(scope: SyncScope): Promise<TrackingSyncOutcome> {
    const owner = this.#currentOwner();

    if (!owner) {
      return "skipped";
    }

    let hasTransientFailure = false;

    for (const session of this.#queue.sessionsAwaitingSync(owner.accountId)) {
      try {
        // oxlint-disable-next-line no-await-in-loop -- Sessions drain in order; one request at a time.
        await this.#syncSession(owner, session, scope);
      } catch (error) {
        if (error instanceof TrackingOwnerChangedError) {
          // Serve the newly signed-in account once this run ends.
          this.#rerunScope ??= scope;

          return "skipped";
        }

        // Local storage and state errors are defects, not connectivity: they propagate.
        if (
          error instanceof TrackingStorageError ||
          error instanceof TrackingStateError
        ) {
          throw error;
        }

        // One session's failure must not hold back the others.
        hasTransientFailure = true;
      }
    }

    if (hasTransientFailure) {
      this.#scheduleRetry();

      return "deferred";
    }

    this.#consecutiveFailures = 0;
    this.#retryAt = 0;

    return "synced";
  }

  async #syncSession(
    owner: TrackingOwner,
    session: LocalTrackingSession,
    scope: SyncScope
  ) {
    const key = { accountId: owner.accountId, sessionId: session.id };

    await this.#syncStop(owner, key, session);

    if (scope === "all") {
      await this.#uploadRetainedPoints(owner, key, session.installationId);
    }
  }

  async #syncStop(
    owner: TrackingOwner,
    key: TrackingSessionKey,
    session: LocalTrackingSession
  ) {
    if (session.stoppedAt === null || session.stopAcknowledged) {
      return;
    }

    this.#assertOwner(owner);

    try {
      await sendStopCommand(session);
    } catch (error) {
      if (!isPermanentRefusal(error)) {
        throw error;
      }

      await this.#reconcileRefusedStop(owner, key, session);

      return;
    }

    this.#store.acknowledgeStop(key);
  }

  /**
   * The server will never accept this stop as sent (for example a stop time
   * outside the session bounds after a clock correction, or a reused command).
   * Resolve it from the session's server state so it cannot block starts forever.
   */
  async #reconcileRefusedStop(
    owner: TrackingOwner,
    key: TrackingSessionKey,
    session: LocalTrackingSession
  ) {
    this.#assertOwner(owner);
    const serverSession = await fetchServerSession(session.id);
    // A 404 sent with another account's cookie says nothing about this session.
    this.#assertOwner(owner);

    if (serverSession.kind === "missing") {
      // A start whose response never arrived: the server never held a slot, so
      // the stop resolves — but only once a delayed commit is no longer possible.
      if (isSafelyUncommitted(session, Date.now())) {
        this.#store.acknowledgeStop(key);

        return;
      }

      if (session.serverStartedAt === null) {
        throw new TrackingSyncError(
          "The server has not confirmed this start yet."
        );
      }

      this.#store.acknowledgeRefusedStop(key);

      return;
    }

    if (serverSession.kind === "open") {
      this.#assertOwner(owner);
      await sendRecoveryStop(session, randomUUID());
    }

    this.#store.acknowledgeRefusedStop(key);
  }

  async #uploadRetainedPoints(
    owner: TrackingOwner,
    key: TrackingSessionKey,
    installationId: string
  ) {
    for (
      let batch = this.#queue.uploadBatch(key, UPLOAD_BATCH_LIMIT);
      batch.length > 0;
      batch = this.#queue.uploadBatch(key, UPLOAD_BATCH_LIMIT)
    ) {
      this.#assertOwner(owner);

      // oxlint-disable-next-line no-await-in-loop -- Each batch is resolved before the next is read.
      const resolution = await uploadBatch(key, installationId, batch);
      // A refusal sent with another account's cookie must not discard this account's points.
      this.#assertOwner(owner);
      const resolved = this.#queue.resolveUpload(key, resolution);

      if (resolved === 0) {
        throw new TrackingSyncError(
          "The server resolved none of the uploaded points."
        );
      }

      if (resolution.closedOnServer) {
        // oxlint-disable-next-line no-await-in-loop -- Must settle before more of this session's work.
        await this.#learnRemoteClosure(owner, key);
      }
    }
  }

  /**
   * An `after_cutoff` rejection means the server closed the session (broker
   * action, completion, recovery from another phone). If this phone is still
   * recording it, stop collecting now instead of saving points that will be refused.
   */
  async #learnRemoteClosure(owner: TrackingOwner, key: TrackingSessionKey) {
    if (this.#store.collectorSession()?.id !== key.sessionId) {
      return;
    }

    this.#assertOwner(owner);
    const serverSession = await fetchServerSession(key.sessionId);

    if (serverSession.kind !== "ended") {
      return;
    }

    this.#store.closeFromServer(key, serverSession.endedAt);

    try {
      await this.#native.stop();
    } catch {
      // The local boundary already rejects callbacks; recovery retries teardown on the next launch or focus.
      this.#store.warn(key, "native_failure");
    }
  }

  #assertOwner(owner: TrackingOwner) {
    if (this.#currentOwner()?.accountId !== owner.accountId) {
      throw new TrackingOwnerChangedError();
    }
  }

  /** Exponential delay from the first retry, capped so queued work is retried at least every few minutes. */
  #scheduleRetry() {
    this.#consecutiveFailures += 1;

    const delayMs = Math.min(
      MAX_RETRY_DELAY_MS,
      FIRST_RETRY_DELAY_MS * 2 ** (this.#consecutiveFailures - 1)
    );

    this.#retryAt = Date.now() + delayMs;
  }
}

function toUploadPoint(point: UploadPoint) {
  return {
    sequence: point.sequence,
    clientCapturedAt: new Date(point.clientCapturedAt).toISOString(),
    latitude: point.latitude,
    longitude: point.longitude,
    accuracy: point.accuracy,
  };
}

/**
 * Uploads one batch. A whole-batch permanent refusal (unknown session,
 * installation conflict, invalid envelope) rejects every point in it: retrying
 * would fail identically and hold the queue forever.
 */
async function uploadBatch(
  key: TrackingSessionKey,
  installationId: string,
  batch: UploadPoint[]
) {
  try {
    const { data } = await withRequestTimeout((signal) =>
      DriverTracking.upload({
        path: { sessionId: key.sessionId },
        body: { installationId, points: batch.map(toUploadPoint) },
        signal,
        throwOnError: true,
      })
    );

    return {
      acknowledged: data.acknowledged,
      rejected: data.rejected.flatMap(({ index }) => {
        const point = batch[index];

        return point ? [point.sequence] : [];
      }),
      closedOnServer: data.rejected.some(({ code }) => code === "after_cutoff"),
    };
  } catch (error) {
    if (!isPermanentRefusal(error)) {
      throw error;
    }

    return {
      acknowledged: [],
      rejected: batch.map(({ sequence }) => sequence),
      closedOnServer: false,
    };
  }
}
