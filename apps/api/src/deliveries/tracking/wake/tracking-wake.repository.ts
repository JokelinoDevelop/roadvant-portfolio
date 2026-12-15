import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, isNull, lte, or, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryTrackingSessions,
  organizations,
} from "@/core/database/schemas";

/** The session's last sign of life: its latest point, or its start while it has none. */
const lastSignalAt = sql`coalesce(
  (SELECT max(p.captured_at) FROM delivery_tracking_points p
    WHERE p.session_id = ${deliveryTrackingSessions.id}),
  ${deliveryTrackingSessions.serverStartedAt}
)`;

/** Wake bookkeeping on tracking sessions. */
@Injectable()
export class TrackingWakeRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * Open sessions of active deliveries, quiet since `quietSince`, not woken
   * since `wokenBefore`. Organizations awaiting deletion are left alone.
   */
  findQuiet(input: { quietSince: Date; wokenBefore: Date; limit: number }) {
    return this.txHost.tx
      .select({
        id: deliveryTrackingSessions.id,
        driverId: deliveryTrackingSessions.driverId,
      })
      .from(deliveryTrackingSessions)
      .innerJoin(
        deliveries,
        eq(deliveries.id, deliveryTrackingSessions.deliveryId)
      )
      .innerJoin(
        organizations,
        eq(organizations.id, deliveryTrackingSessions.organizationId)
      )
      .where(
        and(
          isNull(deliveryTrackingSessions.endedAt),
          eq(deliveries.status, "active"),
          isNull(organizations.deletionRequestedAt),
          sql`${lastSignalAt} <= ${input.quietSince}`,
          wokenBefore(input.wokenBefore)
        )
      )
      .limit(input.limit);
  }

  /**
   * Claims the wake: records it unless another scan (on any instance) woke
   * the session since `wokenBefore`. True when this caller claimed it.
   */
  async claimWake(sessionId: string, sentAt: Date, wokenBeforeAt: Date) {
    const claimed = await this.txHost.tx
      .update(deliveryTrackingSessions)
      .set({ lastWakeSentAt: sentAt })
      .where(
        and(
          eq(deliveryTrackingSessions.id, sessionId),
          isNull(deliveryTrackingSessions.endedAt),
          wokenBefore(wokenBeforeAt)
        )
      )
      .returning({ id: deliveryTrackingSessions.id });

    return claimed.length > 0;
  }
}

function wokenBefore(at: Date) {
  return or(
    isNull(deliveryTrackingSessions.lastWakeSentAt),
    lte(deliveryTrackingSessions.lastWakeSentAt, at)
  );
}
