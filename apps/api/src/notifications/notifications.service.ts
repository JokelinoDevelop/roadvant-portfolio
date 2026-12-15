import { Injectable } from "@nestjs/common";
import {
  notificationContentSchema,
  notificationNeedsAction,
} from "@roadvant/shared/notifications";

import { encodeNotificationsCursor } from "./dto/notifications.dto";
import type { NotificationsQuery } from "./dto/notifications.dto";
import {
  NotificationNotFoundException,
  NotificationsCursorInvalidException,
} from "./notifications.exceptions";
import { NotificationsRepository } from "./notifications.repository";
import type { InboxScope } from "./notifications.repository";

/** The signed-in user's own notifications in their active organization. */
@Injectable()
export class NotificationsService {
  constructor(private readonly notifications: NotificationsRepository) {}

  /** A page of notifications, newest first, with the cursor for older ones. */
  async list(scope: InboxScope, query: NotificationsQuery) {
    if (
      query.cursor &&
      !(await this.notifications.exists(scope, query.cursor.id))
    ) {
      throw new NotificationsCursorInvalidException();
    }

    // One extra row tells whether an older page exists.
    const rows = await this.notifications.listPage(scope, {
      beforeId: query.cursor?.id,
      deliveryId: query.deliveryId,
      limit: query.limit + 1,
      unreadOnly: query.unread,
    });

    const page = rows.slice(0, query.limit).map(withContent);
    const oldest = page.at(-1);

    return {
      data: page,
      nextCursor:
        rows.length > query.limit && oldest
          ? encodeNotificationsCursor({ id: oldest.id })
          : null,
    };
  }

  async unreadCount(scope: InboxScope) {
    return { count: await this.notifications.countUnread(scope) };
  }

  /** Idempotent: marking a read notification again keeps its first read time. */
  async markRead(scope: InboxScope, id: string) {
    const markedId = await this.notifications.markRead(scope, id, new Date());

    if (!markedId) {
      throw new NotificationNotFoundException();
    }
  }

  /**
   * The deliveries the reader has unread notifications about: those waiting
   * on the office first, then by the newest.
   */
  async unreadByDelivery(scope: InboxScope) {
    const deliveries = await this.notifications.unreadByDelivery(scope);

    const data = deliveries
      .map(({ headline, ...delivery }) => ({
        ...delivery,
        headline: withContent(headline),
      }))
      .toSorted(
        (a, b) =>
          Number(notificationNeedsAction(b.headline.kind)) -
            Number(notificationNeedsAction(a.headline.kind)) ||
          b.latestAt.getTime() - a.latestAt.getTime()
      );

    return { data };
  }

  /** Marks the unread notifications read: one delivery's, or every one. */
  async markAllRead(scope: InboxScope, deliveryId?: string) {
    await this.notifications.markAllRead(scope, new Date(), deliveryId);
  }
}

type StoredNotification = Awaited<
  ReturnType<NotificationsRepository["listPage"]>
>[number];

/** Re-reads kind and payload as one checked pair, as they were written. */
function withContent({ kind, payload, ...notification }: StoredNotification) {
  return {
    ...notification,
    ...notificationContentSchema.parse({ kind, payload }),
  };
}
