import { and, asc, eq, inArray } from "drizzle-orm";

import type { TrackingDb } from "./tracking-connection";
import { trackingPoints, trackingSessions } from "./tracking-db-schema";
import type {
  LocalTrackingSession,
  LocationFix,
  TrackingSessionKey,
} from "./tracking-store-schema";

/**
 * Appends sampled fixes with consecutive sequences and advances the session's
 * sequence and sampling cursor. Call inside the caller's transaction so a failed
 * insert rolls back without consuming a sequence.
 */
export function appendSessionPoints(
  db: TrackingDb,
  session: LocalTrackingSession,
  fixes: LocationFix[]
) {
  if (fixes.length === 0) {
    return;
  }

  db.insert(trackingPoints)
    .values(
      fixes.map((fix, index) => ({
        sessionId: session.id,
        sequence: session.nextSequence + index,
        clientCapturedAt: fix.timestamp,
        latitude: fix.coords.latitude,
        longitude: fix.coords.longitude,
        accuracy: fix.coords.accuracy,
      }))
    )
    .run();

  db.update(trackingSessions)
    .set({
      nextSequence: session.nextSequence + fixes.length,
      lastCapturedAt: fixes.at(-1)?.timestamp,
    })
    .where(eq(trackingSessions.id, session.id))
    .run();
}

/** Points of one session, visible only to the account that owns it, in sequence order. */
export function listSessionPoints(db: TrackingDb, key: TrackingSessionKey) {
  return ownedPointsQuery(db, key).all();
}

/** The oldest retained points of one owned session, at most `limit`. */
export function listUploadBatch(
  db: TrackingDb,
  key: TrackingSessionKey,
  limit: number
) {
  return ownedPointsQuery(db, key).limit(limit).all();
}

/** Deletes the given sequences of one session and returns how many existed. */
export function deleteSessionPoints(
  db: TrackingDb,
  sessionId: string,
  sequences: number[]
) {
  if (sequences.length === 0) {
    return 0;
  }

  return db
    .delete(trackingPoints)
    .where(
      and(
        eq(trackingPoints.sessionId, sessionId),
        inArray(trackingPoints.sequence, sequences)
      )
    )
    .returning({ sequence: trackingPoints.sequence })
    .all().length;
}

function ownedPointsQuery(
  db: TrackingDb,
  { accountId, sessionId }: TrackingSessionKey
) {
  return db
    .select({
      sessionId: trackingPoints.sessionId,
      sequence: trackingPoints.sequence,
      clientCapturedAt: trackingPoints.clientCapturedAt,
      latitude: trackingPoints.latitude,
      longitude: trackingPoints.longitude,
      accuracy: trackingPoints.accuracy,
    })
    .from(trackingPoints)
    .innerJoin(
      trackingSessions,
      eq(trackingSessions.id, trackingPoints.sessionId)
    )
    .where(
      and(
        eq(trackingSessions.accountId, accountId),
        eq(trackingSessions.id, sessionId)
      )
    )
    .orderBy(asc(trackingPoints.sequence));
}
