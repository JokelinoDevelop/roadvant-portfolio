import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

import { organizationSlugSchema } from "../organizations.schema";

export const createOrganizationBodySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(100, "Name must be at most 100 characters"),
  slug: organizationSlugSchema,
  userId: z.uuid("User ID must be a valid UUID"), // The user who is an owner of the organization
});

export class CreateOrganizationDto extends createZodDto(
  createOrganizationBodySchema
) {}

export type ICreateOrganizationBody = z.infer<
  typeof createOrganizationBodySchema
>;

/** What `POST /organizations` returns — no `owner`, no `metadata`. */
export const createOrganizationResponseSchema = z.object({
  createdAt: isoDateTimeSchema,
  id: z.uuid(),
  logo: z.string().nullable(),
  name: z.string(),
  slug: z.string(),
});

export class CreateOrganizationResponseDto extends createZodDto(
  createOrganizationResponseSchema
) {}

export type ICreateOrganizationResponse = z.infer<
  typeof createOrganizationResponseSchema
>;

/**
 * What the handler returns — the pre-serialization side of the response schema
 * (dates still `Date`).
 */
export type ICreateOrganizationResponseInput = z.input<
  typeof createOrganizationResponseSchema
>;
