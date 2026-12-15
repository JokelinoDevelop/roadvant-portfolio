import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const snoozeAttentionSchema = z.strictObject({
  /** When the load counts in Needs attention again: later than now, within a week. */
  until: z.iso.datetime(),
});

export class SnoozeAttentionDto extends createZodDto(snoozeAttentionSchema) {}

export const attentionSnoozeResponseSchema = z.object({
  /** Null once the snooze has ended. */
  attentionSnoozedUntil: isoDateTimeSchema.nullable(),
});

export class AttentionSnoozeResponseDto extends createZodDto(
  attentionSnoozeResponseSchema
) {}

export type AttentionSnoozeResponseInput = z.input<
  typeof attentionSnoozeResponseSchema
>;
