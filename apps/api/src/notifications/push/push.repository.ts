import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, lt, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { notificationDeliveries, notifications } from "@/core/database/schemas";

import { PUSH_ATTEMPTS } from "./push.queue";

const isPendingPush = and(
  eq(notificationDeliveries.channel, "push"),
  eq(notificationDeliveries.status, "pending")
);

/** Push rows of `notification_deliveries` and the notification each one sends. */
@Injectable()
export class PushRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * Pending pushes with attempts left, oldest first, for the reconciler. A
   * push that used its attempts without being finished is not retried again.
   */
  async findPendingIds(limit: number) {
    const rows = await this.txHost.tx
      .select({ id: notificationDeliveries.id })
      .from(notificationDeliveries)
      .where(
        and(
          isPendingPush,
          lt(notificationDeliveries.attemptCount, PUSH_ATTEMPTS)
        )
      )
      .orderBy(asc(notificationDeliveries.createdAt))
      .limit(limit);

    return rows.map((row) => row.id);
  }

  /** Pending pushes of one delivery's notifications, right after they commit. */
  async findPendingIdsForDelivery(deliveryId: string) {
    const rows = await this.txHost.tx
      .select({ id: notificationDeliveries.id })
      .from(notificationDeliveries)
      .innerJoin(
        notifications,
        eq(notifications.id, notificationDeliveries.notificationId)
      )
      .where(and(isPendingPush, eq(notifications.deliveryId, deliveryId)));

    return rows.map((row) => row.id);
  }

  async findForSending(pushId: string) {
    const [row] = await this.txHost.tx
      .select({
        status: notificationDeliveries.status,
        notificationId: notifications.id,
        recipientUserId: notifications.recipientUserId,
        kind: notifications.kind,
        payload: notifications.payload,
      })
      .from(notificationDeliveries)
      .innerJoin(
        notifications,
        eq(notifications.id, notificationDeliveries.notificationId)
      )
      .where(eq(notificationDeliveries.id, pushId))
      .limit(1);

    return row;
  }

  /** Records a finished attempt; only a still-pending push changes. */
  async finish(
    pushId: string,
    status: "sent" | "failed" | "skipped",
    attemptedAt: Date
  ) {
    await this.txHost.tx
      .update(notificationDeliveries)
      .set({
        status,
        attemptedAt,
        attemptCount: sql`${notificationDeliveries.attemptCount} + 1`,
      })
      .where(and(eq(notificationDeliveries.id, pushId), isPendingPush));
  }

  /** Records an attempt that will be retried; the push stays pending. */
  async recordRetry(pushId: string, attemptedAt: Date) {
    await this.txHost.tx
      .update(notificationDeliveries)
      .set({
        attemptedAt,
        attemptCount: sql`${notificationDeliveries.attemptCount} + 1`,
      })
      .where(and(eq(notificationDeliveries.id, pushId), isPendingPush));
  }
}
