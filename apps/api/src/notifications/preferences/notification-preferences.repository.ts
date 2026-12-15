import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import type {
  BrokerNotificationKind,
  EmailHours,
} from "@roadvant/shared/notifications";
import { and, eq, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  notificationEmailHours,
  notificationPreferences,
  organizations,
} from "@/core/database/schemas";

import type { NotificationScope } from "../notifications.repository";

/** Stored notification choices and email hours. */
@Injectable()
export class NotificationPreferencesRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  findForUser({ organizationId, recipientUserId }: NotificationScope) {
    return this.txHost.tx
      .select({
        kind: notificationPreferences.kind,
        inApp: notificationPreferences.inApp,
        email: notificationPreferences.email,
      })
      .from(notificationPreferences)
      .where(
        and(
          eq(notificationPreferences.userId, recipientUserId),
          eq(notificationPreferences.organizationId, organizationId)
        )
      );
  }

  async upsertMany(
    { organizationId, recipientUserId }: NotificationScope,
    choices: { kind: BrokerNotificationKind; inApp: boolean; email: boolean }[]
  ) {
    await this.txHost.tx
      .insert(notificationPreferences)
      .values(
        choices.map((choice) => ({
          ...choice,
          userId: recipientUserId,
          organizationId,
        }))
      )
      .onConflictDoUpdate({
        target: [
          notificationPreferences.userId,
          notificationPreferences.organizationId,
          notificationPreferences.kind,
        ],
        set: {
          inApp: sql`excluded.in_app`,
          email: sql`excluded.email`,
          updatedAt: sql`now()`,
        },
      });
  }

  /** The person's email hours, or null when never saved. */
  async findEmailHours({ organizationId, recipientUserId }: NotificationScope) {
    const [row] = await this.txHost.tx
      .select({
        enabled: notificationEmailHours.enabled,
        startMinute: notificationEmailHours.startMinute,
        endMinute: notificationEmailHours.endMinute,
        days: notificationEmailHours.days,
      })
      .from(notificationEmailHours)
      .where(
        and(
          eq(notificationEmailHours.userId, recipientUserId),
          eq(notificationEmailHours.organizationId, organizationId)
        )
      );

    return row ?? null;
  }

  async upsertEmailHours(
    { organizationId, recipientUserId }: NotificationScope,
    hours: EmailHours
  ) {
    await this.txHost.tx
      .insert(notificationEmailHours)
      .values({ ...hours, userId: recipientUserId, organizationId })
      .onConflictDoUpdate({
        target: [
          notificationEmailHours.userId,
          notificationEmailHours.organizationId,
        ],
        set: { ...hours, updatedAt: sql`now()` },
      });
  }

  /** The time zone the hours are read in. The organization exists (session). */
  async findTimeZone(organizationId: string) {
    const [row] = await this.txHost.tx
      .select({ timeZone: organizations.timeZone })
      .from(organizations)
      .where(eq(organizations.id, organizationId));

    if (!row) {
      throw new Error(`Organization ${organizationId} not found`);
    }

    return row.timeZone;
  }
}
