import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

import { organizationSlugSchema } from "../organizations.schema";

export const updateOrganizationBodySchema = z
  .object({
    logo: z.url("Logo must be a valid URL").nullable(),
    name: z
      .string()
      .trim()
      .min(1, "Name is required")
      .max(100, "Name must be at most 100 characters"),
    slug: organizationSlugSchema,
    userId: z.uuid("User ID must be a valid UUID"),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided",
  });

export class UpdateOrganizationDto extends createZodDto(
  updateOrganizationBodySchema
) {}

export type IUpdateOrganizationBody = z.infer<
  typeof updateOrganizationBodySchema
>;

/** What `PATCH /organizations/:id` returns — no `metadata`. */
export const updateOrganizationResponseSchema = z.object({
  createdAt: isoDateTimeSchema,
  id: z.uuid(),
  logo: z.string().nullable(),
  name: z.string(),
  owner: z
    .object({
      email: z.email(),
      id: z.uuid(),
      name: z.string(),
    })
    .nullable(),
  slug: z.string(),
});

export class UpdateOrganizationResponseDto extends createZodDto(
  updateOrganizationResponseSchema
) {}

export type IUpdateOrganizationResponse = z.infer<
  typeof updateOrganizationResponseSchema
>;

/**
 * What the handler returns — the pre-serialization side of the response schema
 * (dates still `Date`).
 */
export type IUpdateOrganizationResponseInput = z.input<
  typeof updateOrganizationResponseSchema
>;
