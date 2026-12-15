import { createZodDto } from "nestjs-zod";
import { z } from "zod";

/** What narrows every group alike; the same params `GET /users` takes. */
export const countUsersQuerySchema = z.object({
  createdFrom: z.iso.datetime().optional(),
  createdTo: z.iso.datetime().optional(),
  excludeSelf: z.stringbool().default(false),
  search: z.string().optional(),
});

export class CountUsersQueryDto extends createZodDto(countUsersQuerySchema) {}

export type ICountUsersQuery = z.infer<typeof countUsersQuerySchema>;

/**
 * `GET /users/counts`: how many users the directory holds in each group worth
 * a tab, under one search, so its tabs need one request instead of one each.
 */
export const countUsersResponseSchema = z.object({
  /** Signed in or used their session in the last 7 days. */
  activeLast7Days: z.number().int().nonnegative(),
  /** Platform role `admin` or `superadmin`. */
  admins: z.number().int().nonnegative(),
  banned: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  unverified: z.number().int().nonnegative(),
});

export class CountUsersResponseDto extends createZodDto(
  countUsersResponseSchema
) {}

export type ICountUsersResponse = z.infer<typeof countUsersResponseSchema>;
