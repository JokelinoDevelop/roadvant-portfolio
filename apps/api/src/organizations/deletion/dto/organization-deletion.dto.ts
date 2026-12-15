import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const organizationDeletionStatusSchema = z.object({
  /** When an owner scheduled the deletion; null when none is scheduled. */
  deletionRequestedAt: isoDateTimeSchema.nullable(),
  /** When the organization is erased unless cancelled before. */
  deletionScheduledFor: isoDateTimeSchema.nullable(),
});

export class OrganizationDeletionStatusDto extends createZodDto(
  organizationDeletionStatusSchema
) {}

export type OrganizationDeletionStatusInput = z.input<
  typeof organizationDeletionStatusSchema
>;

export const scheduleOrganizationDeletionSchema = z.strictObject({
  /** The organization's name, typed to confirm. */
  name: z.string().trim().min(1),
  /** The code emailed by `POST /organizations/deletion/code`. */
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/u, "Enter the 6-digit code"),
});

export class ScheduleOrganizationDeletionDto extends createZodDto(
  scheduleOrganizationDeletionSchema
) {}
