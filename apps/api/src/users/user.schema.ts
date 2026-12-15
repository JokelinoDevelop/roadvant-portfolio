import { z } from "zod";

import { GLOBAL_ROLES } from "@/auth/global.permissions";
import { ORGANIZATION_ROLES } from "@/auth/organization.permissions";
import { isoDateTimeSchema } from "@/common/schemas/date.schema";

/** An organization the user belongs to, and their role in it. */
const userMembershipSchema = z.object({
  id: z.uuid(),
  logo: z.string().nullable(),
  name: z.string(),
  role: z.enum(ORGANIZATION_ROLES),
});

/**
 * A user as the platform admin's directory shows them: one row of
 * `GET /users`, and the whole of `GET /users/:id`.
 */
export const userListItemSchema = z.object({
  banExpires: isoDateTimeSchema.nullable(),
  banReason: z.string().nullable(),
  banned: z.boolean().nullable(),
  createdAt: isoDateTimeSchema,
  email: z.email(),
  emailVerified: z.boolean(),
  id: z.uuid(),
  image: z.string().nullable(),
  /** The last sign-in or session refresh; null for someone never signed in. */
  lastActiveAt: isoDateTimeSchema.nullable(),
  /** Alphabetical by organization name. */
  organizations: z.array(userMembershipSchema),
  name: z.string(),
  role: z.enum(GLOBAL_ROLES),
  updatedAt: isoDateTimeSchema,
});

export type IUserMembership = z.infer<typeof userMembershipSchema>;
