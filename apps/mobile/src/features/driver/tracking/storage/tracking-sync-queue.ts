import { and, asc, eq, exists, isNotNull, or, sql } from "drizzle-orm";

import { TrackingStateError } from "../tracking.exceptions";
import { persist } from "./persist";
import type { TrackingDb } from "./tracking-connection";
import { trackingPoints, trackingSessions } from "./tracking-db-schema";
import { deleteSessionPoints, listUploadBatch } from "./tracking-points";
import { sessionMatches } from "./tracking-store";
import type { TrackingSessionKey } from "./tracking-store-schema";

/** Server outcomes for one uploaded batch, as sequences. */
export type UploadResolution = { acknowledged: number[]; rejected: number[] };

/**
 * Local work still owed to the server: unacknowledged stop commands and
 * retained points. Every read and write is scoped to the owning account.
 */
export class TrackingSyncQueue {
  readonly #db: TrackingDb;

  /** Expects a connection that has already been configured and migrated. */
  constructor(db: TrackingDb) {
    this.#db = db;
  }

  /** The account's sessions with a pending stop or retained points, oldest first. */
  sessionsAwaitingSync(accountId: string) {
    return persist(() => {
      const hasRetainedPoints = exists(
        this.#db
          .select({ present: sql`1` })
          .from(trackingPoints)
          .where(eq(trackingPoints.sessionId, trackingSessions.id))
      );

      const hasPendingStop = and(
        isNotNull(trackingSessions.stoppedAt),
        eq(trackingSessions.stopAcknowledged, false)
      );

      return this.#db
        .select()
        .from(trackingSessions)
        .where(
          and(
            eq(trackingSessions.accountId, accountId),
            or(hasPendingStop, hasRetainedPoints)
          )
        )
        .orderBy(asc(trackingSessions.clientStartedAt))
        .all();
    });
  }

  /** The oldest retained points of one session, at most `limit`, in sequence order. */
  uploadBatch(key: TrackingSessionKey, limit: number) {
    return persist(() => listUploadBatch(this.#db, key, limit));
  }

  /**
   * Deletes points the server acknowledged or permanently rejected and adds the
   * rejections to the session's durable count. Returns how many points resolved.
   */
  resolveUpload(key: TrackingSessionKey, resolution: UploadResolution) {
    return persist(() =>
      this.#db.transaction((tx) => {
        if (
          !tx.select().from(trackingSessions).where(sessionMatches(key)).get()
        ) {
          throw new TrackingStateError(
            "Tracking session is unavailable for this account."
          );
        }

        const acknowledgedCount = deleteSessionPoints(
          tx,
          key.sessionId,
          resolution.acknowledged
        );

        const rejectedCount = deleteSessionPoints(
          tx,
          key.sessionId,
          resolution.rejected
        );

        if (rejectedCount > 0) {
          tx.update(trackingSessions)
            .set({
              rejectedPoints: sql`${trackingSessions.rejectedPoints} + ${rejectedCount}`,
            })
            .where(sessionMatches(key))
            .run();
        }

        return acknowledgedCount + rejectedCount;
      })
    );
  }
}
