import { randomUUID } from "expo-crypto";

import { logger } from "@/lib/logger";

import type { TrackingStore } from "./storage/tracking-store";
import type {
  LocalTrackingSession,
  SentStopReason,
  TrackingSessionKey,
} from "./storage/tracking-store-schema";
import type { TrackingOwner } from "./tracking-collection";
import type { trackingNative } from "./tracking-native";
import { fetchServerSession } from "./tracking-server-session";
import type { ServerSessionState } from "./tracking-server-session";
import { trackingSessionStatus } from "./tracking-session-status";

type TrackingNative = Pick<
  typeof trackingNative,
  "hasPermissions" | "inspect" | "start" | "stop"
>;

/**
 * Brings retained local state back in line with native collection and the
 * server after a crash, process kill, or account change. It never invents a
 * session: it only resolves a stuck start, restores collection for a session
 * this phone was already recording, or closes what can no longer record.
 * Closed sessions leave their stop for `TrackingSync` to send.
 */
export class TrackingRecovery {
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
   * After sign-out, session expiry, or another account signing in: stop the
   * device's open session if the signed-in account (or nobody) does not own it.
   * Purely local, so it works offline; the stop syncs when its owner returns.
   */
  async releaseForeignCollector() {
    const collector = this.#store.collectorSession();

    if (!collector || collector.accountId === this.#currentOwner()?.accountId) {
      return;
    }

    const key = { accountId: collector.accountId, sessionId: collector.id };

    this.#close(key, "authentication_loss");
    await this.#stopNative(key);
  }

  /**
   * On launch and app focus, for the signed-in account's unresolved session.
   * Server lookups that fail (offline) leave the session as it is; a recording
   * session is still restored, since it was authorized when it started.
   */
  async recover() {
    await this.#stopOrphanedCollector();

    const owner = this.#currentOwner();

    const session = owner
      ? this.#store.unresolvedSession(owner.accountId)
      : null;

    if (!(owner && session)) {
      return;
    }

    const key = { accountId: owner.accountId, sessionId: session.id };
    const status = trackingSessionStatus(session);

    if (status === "starting") {
      await this.#recoverInterruptedStart(key, session);
    } else if (status === "recording") {
      await this.#recoverRecording(key, session);
    }
  }

  /**
   * The app died between persisting a start and enabling collection. Native
   * success was never confirmed, so the session must not record: resolve it
   * against the server and close it. A start the server never saw is discarded
   * only once a delayed commit is no longer possible.
   */
  async #recoverInterruptedStart(
    key: TrackingSessionKey,
    session: LocalTrackingSession
  ) {
    await this.#stopNative(key);

    if (session.serverStartedAt !== null) {
      this.#close(key, "startup_failure");

      return;
    }

    const serverSession = await lookupServerSession(session.id);

    if (!serverSession) {
      return;
    }

    if (serverSession.kind === "missing") {
      // Closing records a stop that sync resolves once the start is safely old.
      this.#close(key, "startup_failure");

      return;
    }

    this.#store.confirmStart(key, serverSession.serverStartedAt);

    if (serverSession.kind === "ended") {
      this.#store.closeFromServer(key, serverSession.endedAt);

      return;
    }

    this.#close(key, "startup_failure");
  }

  /**
   * A session that derives `recording` may have lost its collector (process
   * kill, storage failure, revoked permission). Learn remote closure first;
   * otherwise restore collection when allowed, or close it so the driver sees
   * recording stopped instead of a silent gap.
   */
  async #recoverRecording(
    key: TrackingSessionKey,
    session: LocalTrackingSession
  ) {
    const serverSession = await lookupServerSession(session.id);

    if (serverSession?.kind === "ended") {
      this.#store.closeFromServer(key, serverSession.endedAt);
      await this.#stopNative(key);

      return;
    }

    if (session.warning === "storage_failure") {
      await this.#stopNative(key);
      this.#close(key, "collection_failure");

      return;
    }

    if (await this.#isCollecting()) {
      return;
    }

    if (!(await this.#native.hasPermissions())) {
      this.#close(key, "permission_loss");

      return;
    }

    // The driver may have stopped while the lookups above were awaited.
    if (!this.#isStillRecording(key)) {
      return;
    }

    try {
      // The time without a collector stays visible as a gap in the saved fixes.
      await this.#native.start();
    } catch {
      await this.#stopNative(key);
      this.#store.warn(key, "native_failure");
      this.#close(key, "collection_failure");

      return;
    }

    // A stop that committed during registration wins: undo what started.
    if (!this.#isStillRecording(key)) {
      await this.#stopNative(key);
    }
  }

  #isStillRecording(key: TrackingSessionKey) {
    const session = this.#store.getSession(key);

    return session !== null && trackingSessionStatus(session) === "recording";
  }

  /**
   * Native collection with no open session behind it saves nothing but keeps
   * the OS location service running, e.g. after a teardown that failed. Stop it.
   */
  async #stopOrphanedCollector() {
    if (this.#store.collectorSession() || !(await this.#isCollecting())) {
      return;
    }

    try {
      await this.#native.stop();
    } catch (error) {
      logger.warn("Could not stop orphaned location collection", error);
    }
  }

  async #isCollecting() {
    try {
      const registration = await this.#native.inspect();

      return registration.registered && registration.locationStarted;
    } catch {
      return false;
    }
  }

  #close(key: TrackingSessionKey, reason: SentStopReason) {
    const session = this.#store.getSession(key);

    this.#store.stop(key, {
      reason,
      stoppedAt: Date.now(),
      commandId: session?.stopCommandId ?? randomUUID(),
    });
  }

  async #stopNative(key: TrackingSessionKey) {
    try {
      await this.#native.stop();
    } catch {
      // The local boundary already rejects callbacks; recovery retries teardown on the next launch or focus.
      this.#store.warn(key, "native_failure");
    }
  }
}

/** Null when the server cannot be reached; local state is then left alone. */
async function lookupServerSession(
  sessionId: string
): Promise<ServerSessionState | null> {
  try {
    return await fetchServerSession(sessionId);
  } catch {
    return null;
  }
}
