import { ApiError, DriverTracking } from "@roadvant/api-client";
import { randomUUID } from "expo-crypto";

import type { TrackingStore } from "./storage/tracking-store";
import type {
  SentStopReason,
  LocalTrackingSession,
  TrackingSessionKey,
} from "./storage/tracking-store-schema";
import type { trackingNative } from "./tracking-native";
import { requireStopBoundary, sendStopCommand } from "./tracking-stop-request";
import {
  TrackingCollectionError,
  TrackingStateError,
} from "./tracking.exceptions";

/** The authenticated account that owns new tracking work. */
export type TrackingOwner = { accountId: string };

type TrackingNative = Pick<
  typeof trackingNative,
  "requestPermissions" | "start" | "stop"
>;

export type TrackingStopOutcome = {
  nativeStop: "stopped" | "failed";
  serverStop: "acknowledged" | "pending";
};

/**
 * Explicit, foreground start/stop of delivery recording. SQLite is committed before
 * every network or native step, so a crash at any point leaves durable work for
 * startup reconciliation rather than an invented or silently lost session.
 */
export class TrackingCollection {
  readonly #store: TrackingStore;
  readonly #currentOwner: () => TrackingOwner | null;
  readonly #native: TrackingNative;

  constructor(
    store: TrackingStore,
    currentOwner: () => TrackingOwner | null,
    native: TrackingNative
  ) {
    this.#store = store;
    this.#currentOwner = currentOwner;
    this.#native = native;
  }

  /**
   * Requests permission, opens the server session, then registers native collection.
   * Recording is reported only after native registration is confirmed; partial
   * startup closes the session locally and on the server with `startup_failure`.
   */
  async startTracking(requestId: string) {
    const owner = this.#requireOwner();
    await this.#native.requestPermissions();
    const installationId = this.#store.installationId(randomUUID);

    const intent = {
      id: randomUUID(),
      accountId: owner.accountId,
      installationId,
      requestId,
      clientStartedAt: Date.now(),
    };

    const key = { accountId: owner.accountId, sessionId: intent.id };

    this.#store.beginStart(intent);

    const serverStartedAt = await this.#openServerSession(key, intent);
    this.#closeIfAccountChanged(key);
    this.#store.confirmStart(key, serverStartedAt);
    await this.#registerNative(key);
    await this.#enableAfterRegistration(key);

    return this.#requireSession(key);
  }

  /**
   * Commits the local stop boundary before native teardown, then sends the stop.
   * Repeated calls retry native teardown and replay the original stop command.
   */
  async stopTracking(
    sessionId: string,
    reason: "driver_stop" | "authentication_loss" = "driver_stop"
  ): Promise<TrackingStopOutcome> {
    const key = { accountId: this.#requireOwner().accountId, sessionId };
    const session = this.#closeLocally(key, reason);
    const nativeStop = await this.#stopNative(key);
    const serverStop = await this.#sendStop(key, session);

    return { nativeStop, serverStop };
  }

  async #openServerSession(
    key: TrackingSessionKey,
    intent: {
      id: string;
      installationId: string;
      requestId: string;
      clientStartedAt: number;
    }
  ) {
    try {
      const { data } = await DriverTracking.start({
        path: { requestId: intent.requestId },
        body: {
          sessionId: intent.id,
          installationId: intent.installationId,
          clientStartedAt: new Date(intent.clientStartedAt).toISOString(),
        },
        throwOnError: true,
      });

      return Date.parse(data.serverStartedAt);
    } catch (error) {
      if (error instanceof ApiError && isRefusedStart(error)) {
        this.#store.discardRefusedStart(key);
      } else {
        // The server may have committed; retain the identity so reconciliation can close it.
        this.#closeLocally(key, "startup_failure");
      }

      throw error;
    }
  }

  async #registerNative(key: TrackingSessionKey) {
    try {
      await this.#native.start();
    } catch (error) {
      // Collection was never enabled, so tear down first: a failed local write must not leave it running.
      await this.#stopNative(key);
      const session = this.#closeLocally(key, "startup_failure");
      await this.#sendStop(key, session);

      throw new TrackingCollectionError(
        "Recording could not start. The delivery session was closed.",
        error
      );
    }
  }

  /** A late start response must never begin collection for an account that is no longer signed in. */
  #closeIfAccountChanged(key: TrackingSessionKey) {
    try {
      this.#assertSameAccount(key);
    } catch (error) {
      this.#closeLocally(key, "authentication_loss");

      throw error;
    }
  }

  /** A stop committed while native registration was pending wins; tear down what registration started. */
  async #enableAfterRegistration(key: TrackingSessionKey) {
    try {
      this.#assertSameAccount(key);
      this.#store.enableCollection(key);
    } catch (error) {
      const accountChanged = this.#currentOwner()?.accountId !== key.accountId;

      await this.#stopNative(key);

      this.#closeLocally(
        key,
        accountChanged ? "authentication_loss" : "startup_failure"
      );

      throw error;
    }
  }

  #closeLocally(key: TrackingSessionKey, reason: SentStopReason) {
    const existing = this.#requireSession(key);

    return this.#store.stop(key, {
      reason,
      stoppedAt: Date.now(),
      commandId: existing.stopCommandId ?? randomUUID(),
    });
  }

  async #stopNative(key: TrackingSessionKey) {
    try {
      await this.#native.stop();

      return "stopped" as const;
    } catch {
      // The local boundary already rejects late callbacks; recovery retries teardown on the next launch or focus.
      this.#store.warn(key, "native_failure");

      return "failed" as const;
    }
  }

  async #sendStop(
    key: TrackingSessionKey,
    session: LocalTrackingSession
  ): Promise<TrackingStopOutcome["serverStop"]> {
    requireStopBoundary(session);

    try {
      this.#assertSameAccount(key);
      await sendStopCommand(session);
    } catch {
      // Offline, uncertain, or refused: the durable stop command stays for sync to retry.
      return "pending";
    }

    this.#store.acknowledgeStop(key);

    return "acknowledged";
  }

  #requireOwner() {
    const owner = this.#currentOwner();

    if (!owner) {
      throw new TrackingStateError("Sign in before recording a delivery.");
    }

    return owner;
  }

  #assertSameAccount({ accountId }: TrackingOwner) {
    if (this.#currentOwner()?.accountId !== accountId) {
      throw new TrackingStateError(
        "The signed-in account changed while recording was starting."
      );
    }
  }

  #requireSession(key: TrackingSessionKey) {
    const session = this.#store.getSession(key);

    if (!session) {
      throw new TrackingStateError(
        "Tracking session is unavailable for this account."
      );
    }

    return session;
  }
}

// Statuses the tracking API returns only before committing a start.
const REFUSED_START_STATUSES = new Set([400, 401, 403, 404, 409]);

/**
 * Proves the server did not open the session. Gateway timeouts, throttling, and
 * other 5xx responses may follow a commit, so their intent is retained instead.
 */
function isRefusedStart(error: ApiError) {
  return REFUSED_START_STATUSES.has(error.status);
}
