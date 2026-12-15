import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { ORGANIZATION_ROLES } from "@/auth/organization.permissions";
import {
  paginatedResponseSchema,
  paginationSchema,
} from "@/common/schemas/pagination.schema";

export const membersSortFields = ["createdAt"] as const;

const orgRolesQuerySchema = z
  .union([z.enum(ORGANIZATION_ROLES), z.array(z.enum(ORGANIZATION_ROLES))])
  .transform((value) => (Array.isArray(value) ? value : [value]))
  .optional();

export const findAllMembersQuerySchema = paginationSchema.extend({
  createdFrom: z.iso.datetime().optional(),
  createdTo: z.iso.datetime().optional(),
  roles: orgRolesQuerySchema,
  search: z.string().optional(),
  sortBy: z.enum(membersSortFields).default("createdAt"),
});

export class FindAllMembersQueryDto extends createZodDto(
  findAllMembersQuerySchema
) {}

export type IFindAllMembersQuery = z.infer<typeof findAllMembersQuerySchema>;

export const findAllMembersResponseSchema = paginatedResponseSchema(
  z.object({
    id: z.uuid(),
    organization: z
      .object({
        id: z.uuid(),
        logo: z.string().nullable(),
        name: z.string(),
        slug: z.string(),
      })
      .nullable(),
    role: z.enum(ORGANIZATION_ROLES),
    user: z
      .object({
        email: z.email(),
        id: z.uuid(),
        image: z.string().nullable(),
        name: z.string(),
      })
      .nullable(),
  })
);

export class FindAllMembersResponseDto extends createZodDto(
  findAllMembersResponseSchema
) {}

export type IFindAllMembersResponse = z.infer<
  typeof findAllMembersResponseSchema
>;
