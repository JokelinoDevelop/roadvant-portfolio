import {
  CHECK_IN_ANSWERS,
  CHECK_IN_DELAY_MINUTES,
  CHECK_IN_STATES,
  CHECK_IN_TRIGGERS,
  MAX_CHECK_IN_NOTE_LENGTH,
} from "@roadvant/shared/check-ins";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

/** A check-in as the broker sees it on a delivery. */
export const checkInSchema = z.object({
  id: z.uuid(),
  trigger: z.enum(CHECK_IN_TRIGGERS),
  state: z.enum(CHECK_IN_STATES),
  requestedAt: isoDateTimeSchema,
  /** Unanswered by then, it expires and the organization is told to call. */
  expiresAt: isoDateTimeSchema,
  answeredAt: isoDateTimeSchema.nullable(),
  answer: z.enum(CHECK_IN_ANSWERS).nullable(),
  /** How late the driver said they will be; 90 means 90 minutes or more. */
  delayMinutes: z.number().int().nullable(),
  note: z.string().nullable(),
});

export class CheckInResponseDto extends createZodDto(checkInSchema) {}

export type CheckInInput = z.input<typeof checkInSchema>;

/** The driver's answer, retried safely with the same `commandId`. */
export const answerCheckInSchema = z.strictObject({
  commandId: z.uuid(),
  answer: z.enum(CHECK_IN_ANSWERS),
  /** How late the driver will be; 90 means 90 minutes or more. */
  delayMinutes: z.literal(CHECK_IN_DELAY_MINUTES).nullable(),
  /** Posted to the delivery's chat too, so the conversation stays in one place. */
  note: z.string().trim().min(1).max(MAX_CHECK_IN_NOTE_LENGTH).nullable(),
  /** One fresh fix taken when answering, when the phone could get one. */
  position: z
    .strictObject({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .nullable(),
});

export class AnswerCheckInDto extends createZodDto(answerCheckInSchema) {}

export type AnswerCheckIn = z.infer<typeof answerCheckInSchema>;

/** A check-in as the driver sees it. */
export const driverCheckInSchema = z.object({
  id: z.uuid(),
  state: z.enum(CHECK_IN_STATES),
  requestedAt: isoDateTimeSchema,
  expiresAt: isoDateTimeSchema,
  answeredAt: isoDateTimeSchema.nullable(),
  answer: z.enum(CHECK_IN_ANSWERS).nullable(),
  delayMinutes: z.number().int().nullable(),
  note: z.string().nullable(),
});

export class DriverCheckInResponseDto extends createZodDto(
  driverCheckInSchema
) {}

export type DriverCheckInInput = z.input<typeof driverCheckInSchema>;

export const openDriverCheckInSchema = z.object({
  /** The check-in waiting for the driver's reply; null when none is. */
  checkIn: driverCheckInSchema.nullable(),
});

export class OpenDriverCheckInResponseDto extends createZodDto(
  openDriverCheckInSchema
) {}

export type OpenDriverCheckInInput = z.input<typeof openDriverCheckInSchema>;
