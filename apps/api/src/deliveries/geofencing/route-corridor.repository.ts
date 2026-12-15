import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { deliveryTrackingSessions } from "@/core/database/schemas";

/** Simplification never coarser than needed: about 20 m... */
const MIN_TOLERANCE_DEGREES = 0.0002;
/** ...and a long route keeps about this many segments. */
const MAX_SEGMENTS = 1000;

/**
 * The route of a session's current leg, the corridor off-route checks use.
 * Stored once per leg: a refresh to the same stop keeps it, so a truck that
 * strays is measured against the road it was given, not one re-planned from
 * where it strayed to.
 */
@Injectable()
export class RouteCorridorRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Whether the session has no route yet for the leg to `stopId`. */
  async needsLegRoute(sessionId: string, stopId: string) {
    const [session] = await this.txHost.tx
      .select({ stopId: deliveryTrackingSessions.routePathStopId })
      .from(deliveryTrackingSessions)
      .where(eq(deliveryTrackingSessions.id, sessionId));

    return session !== undefined && session.stopId !== stopId;
  }

  /**
   * Starts the leg to `stopId` with the provider's route (an encoded
   * polyline, decoded and simplified by PostGIS), or with none when the
   * provider gave no geometry. Does nothing if that leg already has one.
   */
  async storeLegRoute(
    sessionId: string,
    stopId: string,
    encodedPath: string | null
  ) {
    const line = sql`ST_LineFromEncodedPolyline(${encodedPath}::text, 5)`;

    const path = sql`(
      SELECT CASE WHEN ST_NPoints(decoded.line) >= 2
        THEN ST_Simplify(
          decoded.line,
          greatest(${MIN_TOLERANCE_DEGREES}::double precision, ST_Length(decoded.line) / ${MAX_SEGMENTS})
        )::geography
      END
      FROM (SELECT ${line} AS line) AS decoded
    )`;

    await this.txHost.tx
      .update(deliveryTrackingSessions)
      .set({
        routePath: sql`${path}`,
        routePathStopId: sql`CASE WHEN ${path} IS NULL THEN NULL ELSE ${stopId}::uuid END`,
        routeOffSince: null,
      })
      .where(
        and(
          eq(deliveryTrackingSessions.id, sessionId),
          sql`${deliveryTrackingSessions.routePathStopId} IS DISTINCT FROM ${stopId}::uuid`
        )
      );
  }
}
