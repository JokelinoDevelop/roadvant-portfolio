import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { ACTION_NOTIFICATION_KINDS } from "@roadvant/shared/notifications";
import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  max,
  or,
  sql,
} from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { notifications } from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { deliveryInScope } from "@/teams/customer-scope/customer-scope.sql";

/** Whose notifications: one user in one organization. */
export type NotificationScope = {
  organizationId: string;
  recipientUserId: string;
};

/**
 * The reader's inbox: their notifications whose delivery is still inside
 * their customer scope. Losing access to a customer hides its notifications.
 */
export type InboxScope = NotificationScope & { customerScope: CustomerScope };

const NOTIFICATION_COLUMNS = {
  id: notifications.id,
  kind: notifications.kind,
  deliveryId: notifications.deliveryId,
  payload: notifications.payload,
  createdAt: notifications.createdAt,
  readAt: notifications.readAt,
};

const notificationPosition = sql`(${notifications.createdAt}, ${notifications.id})`;

function positionOf(notificationId: string) {
  return sql`(SELECT p.created_at, p.id FROM ${notifications} p WHERE p.id = ${notificationId}::uuid)`;
}

function inScope({
  organizationId,
  recipientUserId,
  customerScope,
}: InboxScope) {
  const visibleDelivery = deliveryInScope(
    customerScope,
    notifications.deliveryId
  );

  return and(
    eq(notifications.recipientUserId, recipientUserId),
    eq(notifications.organizationId, organizationId),
    visibleDelivery
      ? or(isNull(notifications.deliveryId), visibleDelivery)
      : undefined
  );
}

/** Reads and read-markers of the reader's own notifications, plus retention. */
@Injectable()
export class NotificationsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Newest first, strictly older than `beforeId` when given. */
  listPage(
    scope: InboxScope,
    {
      beforeId,
      deliveryId,
      limit,
      unreadOnly,
    }: {
      beforeId?: string;
      deliveryId?: string;
      limit: number;
      unreadOnly: boolean;
    }
  ) {
    return this.txHost.tx
      .select(NOTIFICATION_COLUMNS)
      .from(notifications)
      .where(
        and(
          inScope(scope),
          unreadOnly ? isNull(notifications.readAt) : undefined,
          deliveryId ? eq(notifications.deliveryId, deliveryId) : undefined,
          beforeId
            ? sql`${notificationPosition} < ${positionOf(beforeId)}`
            : undefined
        )
      )
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(limit);
  }

  async exists(scope: InboxScope, id: string) {
    const [row] = await this.txHost.tx
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(inScope(scope), eq(notifications.id, id)))
      .limit(1);

    return row !== undefined;
  }

  async countUnread(scope: InboxScope) {
    const [row] = await this.txHost.tx
      .select({ total: count() })
      .from(notifications)
      .where(and(inScope(scope), isNull(notifications.readAt)));

    return row?.total ?? 0;
  }

  /** Marks one notification read, keeping an earlier read time. Returns its id, or undefined when not the reader's. */
  async markRead(scope: InboxScope, id: string, readAt: Date) {
    const [row] = await this.txHost.tx
      .update(notifications)
      .set({
        readAt: sql<Date>`coalesce(${notifications.readAt}, ${readAt})`,
      })
      .where(and(inScope(scope), eq(notifications.id, id)))
      .returning({ id: notifications.id });

    return row?.id;
  }

  /**
   * The reader's unread notifications by delivery: how many, when the newest
   * arrived, and the one that speaks for them, which is the newest that waits
   * on the office or else the newest.
   */
  async unreadByDelivery(scope: InboxScope) {
    const unread = and(
      inScope(scope),
      isNull(notifications.readAt),
      isNotNull(notifications.deliveryId)
    );

    const needsAction = inArray(notifications.kind, [
      ...ACTION_NOTIFICATION_KINDS,
    ]);

    const [totals, headlines] = await Promise.all([
      this.txHost.tx
        .select({
          deliveryId: notifications.deliveryId,
          latestAt: max(notifications.createdAt),
          total: count(),
        })
        .from(notifications)
        .where(unread)
        .groupBy(notifications.deliveryId),
      this.txHost.tx
        .selectDistinctOn([notifications.deliveryId], NOTIFICATION_COLUMNS)
        .from(notifications)
        .where(unread)
        .orderBy(
          notifications.deliveryId,
          sql`${needsAction} DESC`,
          desc(notifications.createdAt),
          desc(notifications.id)
        ),
    ]);

    const headlineOf = new Map(
      headlines.map((headline) => [headline.deliveryId, headline])
    );

    return totals.flatMap(({ deliveryId, latestAt, total }) => {
      const headline = headlineOf.get(deliveryId);

      return deliveryId && latestAt && headline
        ? [{ count: total, deliveryId, headline, latestAt }]
        : [];
    });
  }

  /** Marks the reader's unread notifications read: one delivery's, or all. */
  async markAllRead(scope: InboxScope, readAt: Date, deliveryId?: string) {
    await this.txHost.tx
      .update(notifications)
      .set({ readAt })
      .where(
        and(
          inScope(scope),
          isNull(notifications.readAt),
          deliveryId ? eq(notifications.deliveryId, deliveryId) : undefined
        )
      );
  }

  /** Deletes up to `limit` of the oldest notifications created before `before`. Returns how many. */
  async deleteCreatedBefore(before: Date, limit: number) {
    const oldest = this.txHost.tx
      .select({ id: notifications.id })
      .from(notifications)
      .where(lt(notifications.createdAt, before))
      .orderBy(notifications.createdAt)
      .limit(limit);

    const deleted = await this.txHost.tx
      .delete(notifications)
      .where(inArray(notifications.id, oldest))
      .returning({ id: notifications.id });

    return deleted.length;
  }
}
