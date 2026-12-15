import {
  BROKER_NOTIFICATION_KINDS,
  emailHoursSchema,
} from "@roadvant/shared/notifications";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const preferenceSchema = z.object({
  kind: z.enum(BROKER_NOTIFICATION_KINDS),
  inApp: z.boolean(),
  email: z.boolean(),
});

export const notificationPreferencesResponseSchema = z.object({
  /** One entry per kind, in display order, with defaults filled in. */
  data: z.array(preferenceSchema),
  /** Defaults filled in when never saved. */
  emailHours: emailHoursSchema,
  /** The organization's time zone, which the hours are read in. */
  timeZone: z.string(),
});

export class NotificationPreferencesResponseDto extends createZodDto(
  notificationPreferencesResponseSchema
) {}

export type NotificationPreferencesResponseInput = z.input<
  typeof notificationPreferencesResponseSchema
>;

export const updateNotificationPreferencesSchema = z
  .object({
    preferences: z
      .array(preferenceSchema)
      .min(1)
      .max(BROKER_NOTIFICATION_KINDS.length)
      .refine(
        (preferences) =>
          new Set(preferences.map(({ kind }) => kind)).size ===
          preferences.length,
        { message: "Each kind may appear once" }
      )
      .optional(),
    emailHours: emailHoursSchema.optional(),
  })
  .refine(
    ({ preferences, emailHours }) =>
      preferences !== undefined || emailHours !== undefined,
    { message: "Provide preferences, email hours or both" }
  );

export class UpdateNotificationPreferencesDto extends createZodDto(
  updateNotificationPreferencesSchema
) {}

export type UpdateNotificationPreferences = z.infer<
  typeof updateNotificationPreferencesSchema
>;
