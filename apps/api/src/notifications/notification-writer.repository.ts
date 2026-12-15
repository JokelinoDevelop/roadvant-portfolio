import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { notificationDeliveries, notifications } from "@/core/database/schemas";
import type { NotificationInsert } from "@/core/database/schemas";

/** Inserts notification rows; the only writer of the notifications table outside its own slice. */
@Injectable()
export class NotificationWriterRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * Insert rows, skipping any recipient who already has the row's dedupe key.
   * Returns the ids of the rows actually inserted.
   */
  async insertNew(rows: NotificationInsert[]) {
    if (rows.length === 0) {
      return [];
    }

    const inserted = await this.txHost.tx
      .insert(notifications)
      .values(rows)
      .onConflictDoNothing({
        target: [notifications.recipientUserId, notifications.dedupeKey],
      })
      .returning({
        id: notifications.id,
        recipientUserId: notifications.recipientUserId,
      });

    return inserted;
  }

  /** Records a delivery over `channel` for each new notification. */
  async insertDeliveries(
    channel: "push" | "email",
    notificationIds: string[],
    status: "pending" | "skipped"
  ) {
    if (notificationIds.length === 0) {
      return;
    }

    await this.txHost.tx.insert(notificationDeliveries).values(
      notificationIds.map((notificationId) => ({
        notificationId,
        channel,
        status,
      }))
    );
  }
}
