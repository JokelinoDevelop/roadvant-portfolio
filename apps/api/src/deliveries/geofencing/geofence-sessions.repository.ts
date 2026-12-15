import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, gte, isNull, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { geographyPoint } from "@/core/database/geography";
import {
  deliveryStops,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
} from "@/core/database/schemas";

import { stationaryPeriodOf } from "./stopped-en-route";
import type { StationaryPeriod } from "./stopped-en-route";

/**
 * The geofence engine's bookkeeping on tracking sessions: the evaluation
 * cursor, the replay marker, and the queries that find sessions with work
 * left. Writers hold the delivery lock, except the replay marker, which is
 * one atomic statement.
 */
@Injectable()
export class GeofenceSessionsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** The session as evaluation needs it. */
  async findSessionForEvaluation(sessionId: string) {
    const [session] = await this.txHost.tx
      .select({
        id: deliveryTrackingSessions.id,
        organizationId: deliveryTrackingSessions.organizationId,
        deliveryId: deliveryTrackingSessions.deliveryId,
        requestId: deliveryTrackingSessions.requestId,
        driverId: deliveryTrackingSessions.driverId,
        serverStartedAt: deliveryTrackingSessions.serverStartedAt,
        clientStartedAt: deliveryTrackingSessions.clientStartedAt,
        clientStoppedAt: deliveryTrackingSessions.clientStoppedAt,
        endedAt: deliveryTrackingSessions.endedAt,
        cursor: deliveryTrackingSessions.geofenceCursorSequence,
        rewind: deliveryTrackingSessions.geofenceRewindSequence,
        routeOffSince: deliveryTrackingSessions.routeOffSince,
        stationarySince: deliveryTrackingSessions.stationarySince,
        stationaryLatitude: deliveryTrackingSessions.stationaryLatitude,
        stationaryLongitude: deliveryTrackingSessions.stationaryLongitude,
        stationaryPointAt: deliveryTrackingSessions.stationaryPointAt,
      })
      .from(deliveryTrackingSessions)
      .where(eq(deliveryTrackingSessions.id, sessionId));

    if (!session) {
      return null;
    }

    const {
      stationarySince,
      stationaryLatitude,
      stationaryLongitude,
      stationaryPointAt,
      ...evaluated
    } = session;

    return {
      ...evaluated,
      stationary: stationaryPeriodOf({
        stationarySince,
        stationaryLatitude,
        stationaryLongitude,
        stationaryPointAt,
      }),
    };
  }

  /**
   * Advances the cursor and stores the off-route and stationary stretches; clears the replay
   * marker once it was replayed. The newest point becomes the session's last
   * position unless a newer one is already stored, so a late page never
   * moves it back.
   */
  async saveProgress(
    sessionId: string,
    progressMade: {
      cursor: number | null;
      rewindReplayed: boolean;
      routeOffSince: Date | null;
      stationary: StationaryPeriod | null;
      newestPoint: {
        capturedAt: Date;
        latitude: number;
        longitude: number;
      } | null;
    }
  ) {
    const { cursor, rewindReplayed, routeOffSince, stationary, newestPoint } =
      progressMade;

    const progress: PgUpdateSetSource<typeof deliveryTrackingSessions> = {
      geofenceCursorSequence: cursor,
      routeOffSince,
      stationarySince: stationary?.since ?? null,
      stationaryLatitude: stationary?.latitude ?? null,
      stationaryLongitude: stationary?.longitude ?? null,
      stationaryPointAt: stationary?.lastPointAt ?? null,
    };

    if (rewindReplayed) {
      progress.geofenceRewindSequence = null;
    }

    if (newestPoint) {
      const isNewer = sql`(${deliveryTrackingSessions.lastPositionAt} IS NULL OR ${deliveryTrackingSessions.lastPositionAt} < ${newestPoint.capturedAt})`;

      progress.lastPosition = sql`CASE WHEN ${isNewer} THEN ${geographyPoint(newestPoint.latitude, newestPoint.longitude)} ELSE ${deliveryTrackingSessions.lastPosition} END`;
      progress.lastPositionAt = sql`CASE WHEN ${isNewer} THEN ${newestPoint.capturedAt}::timestamptz ELSE ${deliveryTrackingSessions.lastPositionAt} END`;
    }

    await this.txHost.tx
      .update(deliveryTrackingSessions)
      .set(progress)
      .where(eq(deliveryTrackingSessions.id, sessionId));
  }

  /** Capture time of one point, to place a replay window. */
  async findCaptureTime(sessionId: string, sequence: number) {
    const [row] = await this.txHost.tx
      .select({ capturedAt: deliveryTrackingPoints.capturedAt })
      .from(deliveryTrackingPoints)
      .where(
        and(
          eq(deliveryTrackingPoints.sessionId, sessionId),
          eq(deliveryTrackingPoints.sequence, sequence)
        )
      );

    return row?.capturedAt ?? null;
  }

  /** The first sequence captured at or after `capturedFrom`, for a replay window. */
  async findFirstSequenceFrom(sessionId: string, capturedFrom: Date) {
    const [row] = await this.txHost.tx
      .select({ sequence: deliveryTrackingPoints.sequence })
      .from(deliveryTrackingPoints)
      .where(
        and(
          eq(deliveryTrackingPoints.sessionId, sessionId),
          gte(deliveryTrackingPoints.capturedAt, capturedFrom)
        )
      )
      .orderBy(asc(deliveryTrackingPoints.capturedAt))
      .limit(1);

    return row?.sequence ?? null;
  }

  /**
   * Marks the delivery's evaluated sessions for a replay from the first point
   * after the latest recorded departure (or the session's start): the
   * candidate shapes or the next stop changed, so visits since may be new.
   * Sessions with nothing evaluated yet need no replay.
   * @returns the sessions marked, to queue.
   */
  async markReplayAfterLatestDeparture(deliveryId: string) {
    const rows = await this.txHost.tx.execute<{ id: string }>(sql`
      UPDATE ${deliveryTrackingSessions} AS s
      SET geofence_rewind_sequence = LEAST(
        coalesce(s.geofence_rewind_sequence, replay.sequence),
        replay.sequence
      )
      FROM (
        SELECT session.id, (
          SELECT p.sequence FROM ${deliveryTrackingPoints} p
          WHERE p.session_id = session.id
            AND p.captured_at >= coalesce((
              SELECT max(stop.departed_at) FROM ${deliveryStops} stop
              WHERE stop.delivery_id = session.delivery_id
                AND stop.archived_at IS NULL
            ), '-infinity'::timestamptz)
          ORDER BY p.captured_at, p.id
          LIMIT 1
        ) AS sequence
        FROM ${deliveryTrackingSessions} session
        WHERE session.delivery_id = ${deliveryId}
          AND session.geofence_cursor_sequence IS NOT NULL
      ) AS replay
      WHERE s.id = replay.id
        AND replay.sequence IS NOT NULL
        AND replay.sequence <= s.geofence_cursor_sequence
      RETURNING s.id
    `);

    return rows.rows.map((row) => row.id);
  }

  /** The delivery's open sessions, to evaluate after a change. */
  async findOpenSessionIds(deliveryId: string) {
    const rows = await this.txHost.tx
      .select({ id: deliveryTrackingSessions.id })
      .from(deliveryTrackingSessions)
      .where(
        and(
          eq(deliveryTrackingSessions.deliveryId, deliveryId),
          isNull(deliveryTrackingSessions.endedAt)
        )
      );

    return rows.map((row) => row.id);
  }

  /**
   * Sessions with work left (a replay pending or a point after the cursor),
   * open or ended within `endedWithinMs` (late uploads after a stop are still
   * accepted). At most `limit`, oldest first.
   */
  /**
   * When the oldest point still waiting for evaluation in an open session
   * was received (null: none waiting). One index probe per open session.
   */
  async findOldestWaitingPointAt(): Promise<Date | null> {
    const rows = await this.txHost.tx.execute<{
      received_at: Date | string | null;
    }>(sql`
      SELECT min(waiting.received_at) AS received_at
      FROM ${deliveryTrackingSessions} s
      CROSS JOIN LATERAL (
        SELECT p.received_at FROM ${deliveryTrackingPoints} p
        WHERE p.session_id = s.id
          AND p.sequence > coalesce(s.geofence_cursor_sequence, -1)
        ORDER BY p.sequence
        LIMIT 1
      ) AS waiting
      WHERE s.ended_at IS NULL
    `);

    const [row] = rows.rows;

    return row?.received_at ? new Date(row.received_at) : null;
  }

  async findSessionsBehind(endedWithinMs: number, limit: number) {
    const rows = await this.txHost.tx.execute<{ id: string }>(sql`
      SELECT s.id FROM ${deliveryTrackingSessions} s
      WHERE (s.ended_at IS NULL
          OR s.ended_at > now() - make_interval(secs => ${endedWithinMs / 1000}))
        AND (
          s.geofence_rewind_sequence IS NOT NULL
          OR EXISTS (
            SELECT 1 FROM ${deliveryTrackingPoints} p
            WHERE p.session_id = s.id
              AND p.sequence > coalesce(s.geofence_cursor_sequence, -1)
          )
        )
      ORDER BY s.server_started_at
      LIMIT ${limit}
    `);

    return rows.rows.map((row) => row.id);
  }
}
