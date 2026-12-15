import { CUSTOMER_ACCESS_LEVELS } from "@roadvant/shared/teams";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { ORGANIZATION_ROLES } from "@/auth/organization.permissions";
import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import {
  paginatedResponseSchema,
  paginationSchema,
} from "@/common/schemas/pagination.schema";
import { teamSummarySchema } from "@/teams/team-summary.schema";

export const organizationMembersSortFields = ["name", "createdAt"] as const;

const organizationMemberSearchSchema = z
  .string()
  .trim()
  .max(100, "Search must be at most 100 characters")
  .transform((value) => (value === "" ? undefined : value))
  .optional();

export const listOrganizationMembersQuerySchema = paginationSchema
  .extend({
    createdFrom: z.iso.datetime().optional(),
    createdTo: z.iso.datetime().optional(),
    search: organizationMemberSearchSchema,
    sortBy: z.enum(organizationMembersSortFields).default("createdAt"),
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

export type IFindAllOrganizationMembersQuery = z.infer<
  typeof listOrganizationMembersQuerySchema
>;

export class ListOrganizationMembersQuery extends createZodDto(
  listOrganizationMembersQuerySchema
) {}

/** One row of `GET /organizations/members` — unchanged member fields. */
export const organizationMemberItemSchema = z.object({
  createdAt: isoDateTimeSchema,
  id: z.uuid(),
  organizationId: z.uuid(),
  role: z.enum(ORGANIZATION_ROLES),
  user: z
    .object({
      email: z.email(),
      id: z.uuid(),
      image: z.string().nullable(),
      name: z.string(),
    })
    .nullable(),
  userId: z.uuid(),
  /** The teams the member is on, by name. */
  teams: z.array(teamSummarySchema),
  /** Which customers the member sees; owners and managers report `all`. */
  customerAccess: z.enum(CUSTOMER_ACCESS_LEVELS),
});

export const listOrganizationMembersResponseSchema = paginatedResponseSchema(
  organizationMemberItemSchema
);

export class ListOrganizationMembersResponse extends createZodDto(
  listOrganizationMembersResponseSchema
) {}

export type IListOrganizationMembersResponse = z.infer<
  typeof listOrganizationMembersResponseSchema
>;

/**
 * What the handler returns — the pre-serialization side of the response schema
 * (dates still `Date`).
 */
export type IListOrganizationMembersResponseInput = z.input<
  typeof listOrganizationMembersResponseSchema
>;
