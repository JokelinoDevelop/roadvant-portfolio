import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { ianaTimeZoneSchema } from "@/common/schemas/time-zone.schema";

/** What a new user sends to open their own organization; the slug is derived. */
export const createOwnOrganizationBodySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(100, "Name must be at most 100 characters"),
  timeZone: ianaTimeZoneSchema,
});

export class CreateOwnOrganizationDto extends createZodDto(
  createOwnOrganizationBodySchema
) {}

export type ICreateOwnOrganizationBody = z.infer<
  typeof createOwnOrganizationBodySchema
>;
