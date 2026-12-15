import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import {
  paginatedResponseSchema,
  paginationSchema,
} from "@/common/schemas/pagination.schema";

export const organizationSortFields = ["name", "createdAt"] as const;

const organizationSearchSchema = z
  .string()
  .trim()
  .max(100, "Search must be at most 100 characters")
  .transform((value) => (value === "" ? undefined : value))
  .optional();

export const findAllOrganizationsQuerySchema = paginationSchema
  .extend({
    createdFrom: z.iso.datetime().optional(),
    createdTo: z.iso.datetime().optional(),
    /** Only organizations an owner has scheduled for deletion. */
    deleting: z.stringbool().default(false),
    search: organizationSearchSchema,
    sortBy: z.enum(organizationSortFields).default("createdAt"),
  })
  .refine(
    (value) => {
      if (!value.createdFrom || !value.createdTo) {
        return true;
      }

      return new Date(value.createdFrom) <= new Date(value.createdTo);
    },
    {
      message: "createdFrom must not be after createdTo",
      path: ["createdFrom"],
    }
  );

export class FindAllOrganizationsQueryDto extends createZodDto(
  findAllOrganizationsQuerySchema
) {}

export type IFindAllOrganizationsQuery = z.infer<
  typeof findAllOrganizationsQuerySchema
>;

/** One row of `GET /organizations` — no `metadata`. */
export const organizationListItemSchema = z.object({
  /** Deliveries waiting for a driver or under way. */
  activeDeliveryCount: z.number().int().nonnegative(),
  createdAt: isoDateTimeSchema,
  /** Set while an owner's deletion request is pending. */
  deletionScheduledFor: isoDateTimeSchema.nullable(),
  id: z.uuid(),
  /** The most recent activity of any member; null if none has signed in. */
  lastActiveAt: isoDateTimeSchema.nullable(),
  memberCount: z.number().int().nonnegative(),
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

export const findAllOrganizationsResponseSchema = paginatedResponseSchema(
  organizationListItemSchema
);

export class FindAllOrganizationsResponseDto extends createZodDto(
  findAllOrganizationsResponseSchema
) {}

export type IFindAllOrganizationsResponse = z.infer<
  typeof findAllOrganizationsResponseSchema
>;

/**
 * What the handler returns — the pre-serialization side of the response schema
 * (dates still `Date`). Annotating the handler with this keeps the controller
 * type-checked against the contract without a mapper.
 */
export type IFindAllOrganizationsResponseInput = z.input<
  typeof findAllOrganizationsResponseSchema
>;
