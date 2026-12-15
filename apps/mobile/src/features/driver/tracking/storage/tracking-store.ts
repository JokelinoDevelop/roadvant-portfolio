import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import type { SamplingProfile } from "../tracking-proximity";
import { selectSampledFixes } from "../tracking-sampling";
import { trackingSessionStatus } from "../tracking-session-status";
import type { TrackingSessionStatus } from "../tracking-session-status";
import { TrackingStateError } from "../tracking.exceptions";
import { persist } from "./persist";
import type { TrackingDb } from "./tracking-connection";
import { trackingMetadata, trackingSessions } from "./tracking-db-schema";
import { appendSessionPoints, listSessionPoints } from "./tracking-points";
import { startIntentSchema, timestampSchema } from "./tracking-store-schema";
import type {
  SentStopReason,
  TrackingSessionKey,
  TrackingStartIntent,
  TrackingWarning,
} from "./tracking-store-schema";

export type LocalStopBoundary = {
  reason: SentStopReason;
  stoppedAt: number;
  commandId: string;
};

type SessionChanges = Partial<typeof trackingSessions.$inferInsert>;

const INSTALLATION_ID_KEY = "installationId";

const isUnresolved = eq(trackingSessions.stopAcknowledged, false);
const isOpen = isNull(trackingSessions.stoppedAt);

/**
 * SQLite is the authority for callback ownership, sequence allocation, and local
 * closure. Short synchronous transactions prevent a stop from interleaving with a
 * location callback in this JS runtime. Every read and write is scoped by
 * `TrackingSessionKey` or account, except the device-wide `collectorSession` that
 * location callbacks write to. No credentials, React state, or QueryClient are involved.
 */
export class TrackingStore {
  readonly #db: TrackingDb;

  /** Expects a connection that has already been configured and migrated. */
  constructor(db: TrackingDb) {
    this.#db = db;
  }

  /** Stable per-install identity, created once and reused across accounts and restarts. */
  installationId(createId: () => string) {
    return persist(() => {
      const saved = this.#db
        .select({ value: trackingMetadata.value })
        .from(trackingMetadata)
        .where(eq(trackingMetadata.key, INSTALLATION_ID_KEY))
        .get();

      if (saved) {
        return saved.value;
      }

      const id = z.uuid().parse(createId());

      this.#db
        .insert(trackingMetadata)
        .values({ key: INSTALLATION_ID_KEY, value: id })
        .run();

      return id;
    });
  }

  /**
   * Persist identity before HTTP. Any open session on the device blocks a start,
   * as does this account's own unacknowledged stop (it still holds the server slot).
   * Another account's pending stop does not: its server slot is not this driver's.
   */
  beginStart(input: TrackingStartIntent) {
    const intent = startIntentSchema.parse(input);

    persist(() => {
      if (this.collectorSession()) {
        throw new TrackingStateError(
          "Recording is still open on this phone. Stop it before starting again."
        );
      }

      const unresolved = this.unresolvedSession(intent.accountId);

      if (unresolved) {
        throw new TrackingStateError(
          unresolved.serverStartedAt === null
            ? "The server hasn't confirmed your last start yet. Try again in a few minutes."
            : "Your last stop has not reached the server yet. Connect to sync it, then try again."
        );
      }

      this.#db.insert(trackingSessions).values(intent).run();
    });
  }

  confirmStart(key: TrackingSessionKey, serverStartedAt: number) {
    persist(() => {
      this.#requireStatus(key, "starting");

      this.#updateSession(key, {
        serverStartedAt: timestampSchema.parse(serverStartedAt),
      });
    });
  }

  /** Callbacks are saved only after this commits, which follows confirmed native registration. */
  enableCollection(key: TrackingSessionKey) {
    persist(() => {
      const session = this.#requireStatus(key, "starting");

      if (session.serverStartedAt === null) {
        throw new TrackingStateError(
          "Only a server-confirmed session may collect."
        );
      }

      this.#updateSession(key, { collecting: true });
    });
  }

  /** Remove a start intent the server definitively refused; it never held a server slot or points. */
  discardRefusedStart(key: TrackingSessionKey) {
    persist(() => {
      const session = this.#requireStatus(key, "starting");

      if (session.serverStartedAt !== null) {
        throw new TrackingStateError(
          "A server-confirmed session cannot be discarded."
        );
      }

      this.#db.delete(trackingSessions).where(sessionMatches(key)).run();
    });
  }

  getSession(key: TrackingSessionKey) {
    return persist(
      () =>
        this.#db
          .select()
          .from(trackingSessions)
          .where(sessionMatches(key))
          .get() ?? null
    );
  }

  /**
   * The device's one open session (no stop boundary yet), whichever account owns
   * it. For collector ownership and start blocking only; never show it in another
   * account's UI.
   */
  collectorSession() {
    return persist(() => findCollectorSession(this.#db));
  }

  /** The account's one session still owed to the server: open, or stopped but unacknowledged. */
  unresolvedSession(accountId: string) {
    return persist(
      () =>
        this.#db
          .select()
          .from(trackingSessions)
          .where(and(eq(trackingSessions.accountId, accountId), isUnresolved))
          .get() ?? null
    );
  }

  /** The account's most recent session for one delivery, resolved or not, for status display. */
  latestSession(accountId: string, requestId: string) {
    return persist(
      () =>
        this.#db
          .select()
          .from(trackingSessions)
          .where(
            and(
              eq(trackingSessions.accountId, accountId),
              eq(trackingSessions.requestId, requestId)
            )
          )
          .orderBy(desc(trackingSessions.clientStartedAt))
          .get() ?? null
    );
  }

  listPoints(key: TrackingSessionKey) {
    return persist(() => listSessionPoints(this.#db, key));
  }

  /**
   * Saves sampled fixes for the recording session. Every callback after local
   * closure is rejected, even if its capture predates the boundary.
   */
  saveLocations(
    locations: unknown[],
    receivedAt: number,
    profile: SamplingProfile = "normal"
  ) {
    persist(() =>
      this.#db.transaction((tx) => {
        const session = findCollectorSession(tx);

        if (!session || trackingSessionStatus(session) !== "recording") {
          return;
        }

        appendSessionPoints(
          tx,
          session,
          selectSampledFixes(session, locations, receivedAt, profile)
        );
      })
    );
  }

  /** Commit this boundary before calling native stop. Repeated stops retain the original boundary. */
  stop(key: TrackingSessionKey, boundary: LocalStopBoundary) {
    return persist(() => {
      const session = this.#requireSession(key);

      if (session.stoppedAt !== null) {
        return session;
      }

      this.#updateSession(key, {
        collecting: false,
        stoppedAt: Math.max(session.clientStartedAt, boundary.stoppedAt),
        stopCommandId: boundary.commandId,
        stopReason: boundary.reason,
      });

      return this.#requireSession(key);
    });
  }

  /** Records server confirmation of the stop, releasing the device for a new start. */
  acknowledgeStop(key: TrackingSessionKey) {
    persist(() => {
      if (this.#requireSession(key).stoppedAt === null) {
        throw new TrackingStateError("Cannot acknowledge an open session.");
      }

      this.#updateSession(key, { stopAcknowledged: true });
    });
  }

  /**
   * The server permanently refused the local stop, but its current state shows the
   * session closed. Resolve it with a durable warning so it never blocks a start.
   */
  acknowledgeRefusedStop(key: TrackingSessionKey) {
    persist(() => {
      if (this.#requireSession(key).stoppedAt === null) {
        throw new TrackingStateError("Cannot acknowledge an open session.");
      }

      this.#updateSession(key, {
        stopAcknowledged: true,
        warning: "stop_refused",
      });
    });
  }

  /**
   * The server closed the session before this phone stopped it. Commits a local
   * boundary at the server's end (callbacks are rejected from now on) and resolves
   * the session, since there is no stop left to send. An existing boundary is kept.
   */
  closeFromServer(key: TrackingSessionKey, serverEndedAt: number) {
    return persist(() => {
      const session = this.#requireSession(key);

      this.#updateSession(key, {
        collecting: false,
        stoppedAt:
          session.stoppedAt ??
          Math.max(
            session.clientStartedAt,
            timestampSchema.parse(serverEndedAt)
          ),
        stopReason: session.stopReason ?? "remote_closure",
        stopAcknowledged: true,
      });

      return this.#requireSession(key);
    });
  }

  warn(key: TrackingSessionKey, warning: TrackingWarning) {
    persist(() => {
      this.#requireSession(key);
      this.#updateSession(key, { warning });
    });
  }

  /** Background-task warning for whichever session is still open; no-op once stopped. */
  warnCollectorSession(warning: TrackingWarning) {
    persist(() => {
      this.#db.update(trackingSessions).set({ warning }).where(isOpen).run();
    });
  }

  #requireSession(key: TrackingSessionKey) {
    const session = this.getSession(key);

    if (!session) {
      throw new TrackingStateError(
        "Tracking session is unavailable for this account."
      );
    }

    return session;
  }

  #requireStatus(key: TrackingSessionKey, status: TrackingSessionStatus) {
    const session = this.#requireSession(key);

    if (trackingSessionStatus(session) !== status) {
      throw new TrackingStateError(`Tracking session is no longer ${status}.`);
    }

    return session;
  }

  #updateSession(key: TrackingSessionKey, changes: SessionChanges) {
    this.#db
      .update(trackingSessions)
      .set(changes)
      .where(sessionMatches(key))
      .run();
  }
}

function findCollectorSession(db: TrackingDb) {
  return db.select().from(trackingSessions).where(isOpen).get() ?? null;
}

export function sessionMatches({ accountId, sessionId }: TrackingSessionKey) {
  return and(
    eq(trackingSessions.id, sessionId),
    eq(trackingSessions.accountId, accountId)
  );
}
