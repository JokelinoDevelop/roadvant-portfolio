import type { NotificationPreferencesResponseDtoOutput } from "@roadvant/api-client";
import { DEFAULT_EMAIL_HOURS } from "@roadvant/shared/notifications";
import { formOptions } from "@tanstack/react-form";

import { toEmailHoursValues } from "./email-hours";
import type { EmailHoursValues } from "./email-hours";

export type NotificationSettings = NotificationPreferencesResponseDtoOutput;

export type NotificationSettingsValues = {
  preferences: NotificationSettings["data"];
  emailHours: EmailHoursValues;
};

export function toNotificationSettingsValues(
  settings: NotificationSettings
): NotificationSettingsValues {
  return {
    preferences: settings.data,
    emailHours: toEmailHoursValues(settings.emailHours),
  };
}

/** The form's shape with nothing in it, for the parts typed against the form. */
export const EMPTY_NOTIFICATION_SETTINGS: NotificationSettingsValues = {
  preferences: [],
  emailHours: toEmailHoursValues(DEFAULT_EMAIL_HOURS),
};

export function notificationSettingsFormOptions(
  savedValues: NotificationSettingsValues
) {
  return formOptions({ defaultValues: savedValues });
}
