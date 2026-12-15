import { Injectable } from "@nestjs/common";
import { notificationContentSchema } from "@roadvant/shared/notifications";

import { env } from "@/env";

import { NotificationRecipientsRepository } from "./notification-recipients.repository";
import { NotificationWriterRepository } from "./notification-writer.repository";
import type {
  BrokerNotificationEvent,
  NotificationEvent,
} from "./notification.schema";
import { effectiveChoice } from "./preferences/notification-preference-defaults";

/**
 * Writes notifications in the caller's transaction, so a notification and the
 * change that caused it commit or roll back together. Writing an occurrence
 * again is a no-op per recipient (see `NotificationEvent.dedupeKey`).
 */
@Injectable()
export class NotificationWriter {
  constructor(
    private readonly recipients: NotificationRecipientsRepository,
    private readonly writer: NotificationWriterRepository
  ) {}

  /**
   * Notify every member of the organization who can read deliveries, sees the
   * delivery's customer and has not muted the kind, and record an email for
   * those who get it by email.
   * The actor is left out: nobody is told about their own action. A driver
   * actor is not a member, so excluding them changes nothing.
   */
  async notifyOrganization(
    organizationId: string,
    event: BrokerNotificationEvent,
    actorId: string | null
  ) {
    const readers = await this.recipients.findDeliveryReaders(
      organizationId,
      event.deliveryId,
      actorId,
      event.kind
    );

    const choices = new Map(
      readers.map(({ userId, choice }) => [
        userId,
        effectiveChoice(event.kind, choice),
      ])
    );

    const inserted = await this.write(
      organizationId,
      readers.flatMap(({ userId }) =>
        choices.get(userId)?.inApp ? [userId] : []
      ),
      event
    );

    await this.writer.insertDeliveries(
      "email",
      inserted.flatMap(({ id, recipientUserId }) =>
        choices.get(recipientUserId)?.email ? [id] : []
      ),
      "pending"
    );

    return inserted;
  }

  /**
   * Notify the driver a request was sent to and record its push in the same
   * transaction: the user it was matched to, or else the user whose verified
   * email it was sent to, unless that account is being deleted. Nobody to
   * notify is not an error; the request email
   * still reaches them. A repeated occurrence writes nothing and pushes nothing.
   */
  async notifyRequestDriver(
    organizationId: string,
    request: { email: string; matchedUserId: string | null },
    event: NotificationEvent
  ) {
    const recipientUserId = await this.recipients.findRequestDriverId(request);

    if (!recipientUserId) {
      return;
    }

    const inserted = await this.write(organizationId, [recipientUserId], event);

    await this.writer.insertDeliveries(
      "push",
      inserted.map(({ id }) => id),
      env.PUSH_NOTIFICATIONS_ENABLED ? "pending" : "skipped"
    );
  }

  private write(
    organizationId: string,
    recipientIds: string[],
    event: NotificationEvent
  ) {
    // Parsed on every write, so a stored payload always matches its kind.
    const { kind, payload } = notificationContentSchema.parse({
      kind: event.kind,
      payload: event.payload,
    });

    return this.writer.insertNew(
      recipientIds.map((recipientUserId) => ({
        organizationId,
        recipientUserId,
        kind,
        deliveryId: event.deliveryId,
        payload,
        dedupeKey: event.dedupeKey,
      }))
    );
  }
}
