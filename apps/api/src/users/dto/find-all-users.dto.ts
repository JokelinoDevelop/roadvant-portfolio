import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { GLOBAL_ROLES } from "@/auth/global.permissions";
import {
  paginatedResponseSchema,
  paginationSchema,
} from "@/common/schemas/pagination.schema";

import { userListItemSchema } from "../user.schema";

export const userSortFields = [
  "name",
  "email",
  "role",
  "createdAt",
  "lastActiveAt",
] as const;

// Repeated query params (`?roles=admin&roles=user`) arrive as an array, but a
// single value (`?roles=admin`) arrives as a scalar — normalize both to an array.
const rolesQuerySchema = z
  .union([z.enum(GLOBAL_ROLES), z.array(z.enum(GLOBAL_ROLES))])
  .transform((value) => (Array.isArray(value) ? value : [value]))
  .optional();

export const findAllUsersQuerySchema = paginationSchema.extend({
  /** Only users last active within this many days. */
  activeWithinDays: z.coerce.number().int().min(1).max(365).optional(),
  createdFrom: z.iso.datetime().optional(),
  createdTo: z.iso.datetime().optional(),
  excludeSelf: z.stringbool().default(false),
  roles: rolesQuerySchema,
  search: z.string().optional(),
  sortBy: z.enum(userSortFields).default("name"),
  status: z.enum(["active", "banned"]).optional(),
  verified: z.enum(["verified", "unverified"]).optional(),
});

export class FindAllUsersQueryDto extends createZodDto(
  findAllUsersQuerySchema
) {}

export type IFindAllUsersQuery = z.infer<typeof findAllUsersQuerySchema>;

export const findAllUsersResponseSchema =
  paginatedResponseSchema(userListItemSchema);

export class FindAllUsersResponseDto extends createZodDto(
  findAllUsersResponseSchema
) {}

export type IFindAllUsersResponse = z.infer<typeof findAllUsersResponseSchema>;

/**
 * What the handler returns — the pre-serialization side of the response schema
 * (dates still `Date`). Annotating the handler with this keeps the controller
 * type-checked against the contract without a mapper.
 */
export type IFindAllUsersResponseInput = z.input<
  typeof findAllUsersResponseSchema
>;
