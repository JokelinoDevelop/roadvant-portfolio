import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, inArray, lt, notInArray, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryRouteSummaries,
  deliveryTrackingSessions,
} from "@/core/database/schemas";

export type ExpiredDelivery = { organizationId: string; deliveryId: string };

type RouteSummaryInsert = typeof deliveryRouteSummaries.$inferInsert;

/** When a delivery closed; only completed and cancelled deliveries have one. */
const closedAt = sql<Date>`coalesce(${deliveries.completedAt}, ${deliveries.cancelledAt})`;

/** Closed deliveries only: an open delivery's route is never purged. */
const isClosed = inArray(deliveries.status, ["completed", "cancelled"]);

/**
 * Reads and deletes recorded routes past retention. It writes only tracking
 * sessions (and through them their points) and route summaries, all owned by
 * the tracking slice.
 */
@Injectable()
export class TrackingRetentionRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * Closed deliveries that closed before `closedBefore` and still have
   * recorded sessions, oldest first, leaving out `excludedIds` (deliveries
   * that failed earlier in this run). Starts from the sessions, which only
   * hold routes not yet purged, so the cost does not grow with purged history.
   */
  findExpired(
    closedBefore: Date,
    limit: number,
    excludedIds: string[]
  ): Promise<ExpiredDelivery[]> {
    return this.txHost.tx
      .select({
        organizationId: deliveries.organizationId,
        deliveryId: deliveries.id,
      })
      .from(deliveryTrackingSessions)
      .innerJoin(
        deliveries,
        and(
          eq(
            deliveries.organizationId,
            deliveryTrackingSessions.organizationId
          ),
          eq(deliveries.id, deliveryTrackingSessions.deliveryId)
        )
      )
      .where(
        and(
          isClosed,
          lt(closedAt, closedBefore),
          excludedIds.length > 0
            ? notInArray(deliveries.id, excludedIds)
            : undefined
        )
      )
      .groupBy(deliveries.organizationId, deliveries.id, closedAt)
      .orderBy(asc(closedAt))
      .limit(limit);
  }

  /**
   * Locks the delivery and confirms, under the lock, that it is still closed
   * and past retention, so a purge can never act on an open delivery.
   */
  async lockIfExpired(
    { organizationId, deliveryId }: ExpiredDelivery,
    closedBefore: Date
  ) {
    const [locked] = await this.txHost.tx
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, deliveryId),
          isClosed,
          lt(closedAt, closedBefore)
        )
      )
      .for("update");

    return locked !== undefined;
  }

  async saveRouteSummary(summary: RouteSummaryInsert) {
    await this.txHost.tx
      .insert(deliveryRouteSummaries)
      .values(summary)
      .onConflictDoNothing({ target: deliveryRouteSummaries.deliveryId });
  }

  /** Deletes the delivery's sessions; their points go with them (cascade). */
  async deleteSessions({ organizationId, deliveryId }: ExpiredDelivery) {
    await this.txHost.tx
      .delete(deliveryTrackingSessions)
      .where(
        and(
          eq(deliveryTrackingSessions.organizationId, organizationId),
          eq(deliveryTrackingSessions.deliveryId, deliveryId)
        )
      );
  }
}
