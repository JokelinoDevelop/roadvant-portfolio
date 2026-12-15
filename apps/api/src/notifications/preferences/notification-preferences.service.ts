import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import {
  BROKER_NOTIFICATION_KINDS,
  DEFAULT_EMAIL_HOURS,
} from "@roadvant/shared/notifications";

import type { NotificationScope } from "../notifications.repository";
import type { UpdateNotificationPreferences } from "./dto/notification-preferences.dto";
import { effectiveChoice } from "./notification-preference-defaults";
import { NotificationPreferencesRepository } from "./notification-preferences.repository";

/** The signed-in user's notification choices in their active organization. */
@Injectable()
export class NotificationPreferencesService {
  constructor(
    private readonly preferences: NotificationPreferencesRepository
  ) {}

  /** Every broker kind with the choice that applies, defaults filled in. */
  async get(scope: NotificationScope) {
    const [rows, emailHours, timeZone] = await Promise.all([
      this.preferences.findForUser(scope),
      this.preferences.findEmailHours(scope),
      this.preferences.findTimeZone(scope.organizationId),
    ]);

    const stored = new Map(
      rows.map(({ kind, inApp, email }) => [kind, { inApp, email }])
    );

    return {
      data: BROKER_NOTIFICATION_KINDS.map((kind) => ({
        kind,
        ...effectiveChoice(kind, stored.get(kind) ?? null),
      })),
      emailHours: emailHours ?? DEFAULT_EMAIL_HOURS,
      timeZone,
    };
  }

  /**
   * Saves the given kinds; others keep their choice. Email is stored off for
   * a kind muted in the inbox, so what is saved is what applies. Email hours
   * are saved when given.
   */
  @Transactional()
  async update(
    scope: NotificationScope,
    { preferences, emailHours }: UpdateNotificationPreferences
  ) {
    if (preferences) {
      await this.preferences.upsertMany(
        scope,
        preferences.map(({ kind, inApp, email }) => ({
          kind,
          inApp,
          email: inApp && email,
        }))
      );
    }

    if (emailHours) {
      await this.preferences.upsertEmailHours(scope, {
        ...emailHours,
        days: emailHours.days.toSorted((a, b) => a - b),
      });
    }

    return this.get(scope);
  }
}
