import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  driverRequests,
  users,
} from "@/core/database/schemas";

import type { TrackingPointsCursor } from "./dto/tracking-history.dto";

type DeliveryScope = { organizationId: string; deliveryId: string };

type PointPageInput = DeliveryScope & {
  sessionId?: string;
  cursor?: TrackingPointsCursor;
  limit: number;
};

/**
 * Effective accepted-point cutoff, mirroring `trackingCutoff` in
 * `tracking-time.ts`: the earlier of the normalized local stop and the server
 * end. A later local stop can tighten it after points were already uploaded.
 * LEAST ignores NULLs; an open, unstopped session has no cutoff.
 */
export const effectiveCutoff = sql`coalesce(least(
  ${deliveryTrackingSessions.clientStoppedAt} - ${deliveryTrackingSessions.clientStartedAt} + ${deliveryTrackingSessions.serverStartedAt},
  ${deliveryTrackingSessions.endedAt}
), 'infinity'::timestamptz)`;

/** Broker history reads, always constrained by organization and delivery. */
@Injectable()
export class TrackingHistoryRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  listSessions({ organizationId, deliveryId }: DeliveryScope) {
    return this.txHost.tx
      .select({
        id: deliveryTrackingSessions.id,
        requestId: deliveryTrackingSessions.requestId,
        driver: {
          id: users.id,
          name: users.name,
          email: driverRequests.email,
        },
        startedAt: deliveryTrackingSessions.serverStartedAt,
        endedAt: deliveryTrackingSessions.endedAt,
        endReason: deliveryTrackingSessions.endReason,
      })
      .from(deliveryTrackingSessions)
      .innerJoin(users, eq(users.id, deliveryTrackingSessions.driverId))
      .innerJoin(
        driverRequests,
        eq(driverRequests.id, deliveryTrackingSessions.requestId)
      )
      .where(this.deliveryFilter({ organizationId, deliveryId }))
      .orderBy(
        asc(deliveryTrackingSessions.serverStartedAt),
        asc(deliveryTrackingSessions.id)
      );
  }

  async sessionExists(scope: DeliveryScope, sessionId: string) {
    const [session] = await this.txHost.tx
      .select({ id: deliveryTrackingSessions.id })
      .from(deliveryTrackingSessions)
      .where(
        and(
          this.deliveryFilter(scope),
          eq(deliveryTrackingSessions.id, sessionId)
        )
      )
      .limit(1);

    return session !== undefined;
  }

  /**
   * Returns up to `limit` points after the cursor in (capturedAt, id) order.
   * Point ids are immutable, so equal capture times keep a stable order.
   */
  listPoints({ sessionId, cursor, limit, ...scope }: PointPageInput) {
    const filters: (SQL | undefined)[] = [
      this.deliveryFilter(scope),
      sql`${deliveryTrackingPoints.capturedAt} <= ${effectiveCutoff}`,
    ];

    if (sessionId) {
      filters.push(eq(deliveryTrackingSessions.id, sessionId));
    }

    if (cursor) {
      filters.push(
        sql`(${deliveryTrackingPoints.capturedAt}, ${deliveryTrackingPoints.id}) > (${cursor.capturedAt}::timestamptz, ${cursor.id}::uuid)`
      );
    }

    return this.txHost.tx
      .select({
        id: deliveryTrackingPoints.id,
        sessionId: deliveryTrackingPoints.sessionId,
        sequence: deliveryTrackingPoints.sequence,
        capturedAt: deliveryTrackingPoints.capturedAt,
        latitude: deliveryTrackingPoints.latitude,
        longitude: deliveryTrackingPoints.longitude,
        accuracy: deliveryTrackingPoints.accuracy,
      })
      .from(deliveryTrackingPoints)
      .innerJoin(
        deliveryTrackingSessions,
        eq(deliveryTrackingSessions.id, deliveryTrackingPoints.sessionId)
      )
      .where(and(...filters))
      .orderBy(
        asc(deliveryTrackingPoints.capturedAt),
        asc(deliveryTrackingPoints.id)
      )
      .limit(limit);
  }

  private deliveryFilter({ organizationId, deliveryId }: DeliveryScope) {
    return and(
      eq(deliveryTrackingSessions.organizationId, organizationId),
      eq(deliveryTrackingSessions.deliveryId, deliveryId)
    );
  }
}
