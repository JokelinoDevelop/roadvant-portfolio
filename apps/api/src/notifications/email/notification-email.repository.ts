import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, lt, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  members,
  notificationDeliveries,
  notificationEmailHours,
  notifications,
  organizations,
  users,
} from "@/core/database/schemas";
import { memberCanSeeCustomer } from "@/teams/customer-scope/customer-scope.sql";

import { NOTIFICATION_EMAIL_ATTEMPTS } from "./notification-email.queue";

const isPendingEmail = and(
  eq(notificationDeliveries.channel, "email"),
  eq(notificationDeliveries.status, "pending")
);

/** Email rows of `notification_deliveries` and what each one sends. */
@Injectable()
export class NotificationEmailRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Pending emails with attempts left, oldest first, for the reconciler. */
  async findPendingIds(limit: number) {
    const rows = await this.txHost.tx
      .select({ id: notificationDeliveries.id })
      .from(notificationDeliveries)
      .where(
        and(
          isPendingEmail,
          lt(notificationDeliveries.attemptCount, NOTIFICATION_EMAIL_ATTEMPTS)
        )
      )
      .orderBy(asc(notificationDeliveries.createdAt))
      .limit(limit);

    return rows.map((row) => row.id);
  }

  /**
   * The email's notification and recipient. `isMember` is false once the
   * recipient has left the organization, whose deliveries they no longer see.
   */
  async findForSending(emailId: string) {
    const [row] = await this.txHost.tx
      .select({
        status: notificationDeliveries.status,
        attemptCount: notificationDeliveries.attemptCount,
        kind: notifications.kind,
        payload: notifications.payload,
        deliveryId: notifications.deliveryId,
        recipientEmail: users.email,
        isMember: sql<boolean>`${members.id} IS NOT NULL`.mapWith(Boolean),
        // Rechecked at send time: access removed after the notification was
        // written stops the email too.
        canSeeDelivery:
          sql<boolean>`(${members.id} IS NOT NULL AND ${memberCanSeeCustomer(
            members,
            sql`(SELECT d.customer_id FROM ${deliveries} d WHERE d.id = ${notifications.deliveryId})`
          )})`.mapWith(Boolean),
        // Written outside the recipient's email hours, read on the
        // organization's clock: the inbox has it, the email is skipped.
        outsideEmailHours:
          sql<boolean>`coalesce(${notificationEmailHours.enabled} AND NOT (
          extract(isodow from ${notifications.createdAt} at time zone ${organizations.timeZone})::int = ANY(${notificationEmailHours.days})
          AND (extract(hour from ${notifications.createdAt} at time zone ${organizations.timeZone}) * 60
            + extract(minute from ${notifications.createdAt} at time zone ${organizations.timeZone}))
            BETWEEN ${notificationEmailHours.startMinute} AND ${notificationEmailHours.endMinute} - 1
        ), false)`.mapWith(Boolean),
      })
      .from(notificationDeliveries)
      .innerJoin(
        notifications,
        eq(notifications.id, notificationDeliveries.notificationId)
      )
      .innerJoin(users, eq(users.id, notifications.recipientUserId))
      .innerJoin(
        organizations,
        eq(organizations.id, notifications.organizationId)
      )
      .leftJoin(
        notificationEmailHours,
        and(
          eq(notificationEmailHours.userId, notifications.recipientUserId),
          eq(
            notificationEmailHours.organizationId,
            notifications.organizationId
          )
        )
      )
      .leftJoin(
        members,
        and(
          eq(members.userId, notifications.recipientUserId),
          eq(members.organizationId, notifications.organizationId)
        )
      )
      .where(eq(notificationDeliveries.id, emailId))
      .limit(1);

    return row;
  }

  /** Records a finished attempt; only a still-pending email changes. */
  async finish(
    emailId: string,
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
      .where(and(eq(notificationDeliveries.id, emailId), isPendingEmail));
  }

  /** Records an attempt that will be retried; the email stays pending. */
  async recordRetry(emailId: string, attemptedAt: Date) {
    await this.txHost.tx
      .update(notificationDeliveries)
      .set({
        attemptedAt,
        attemptCount: sql`${notificationDeliveries.attemptCount} + 1`,
      })
      .where(and(eq(notificationDeliveries.id, emailId), isPendingEmail));
  }
}
