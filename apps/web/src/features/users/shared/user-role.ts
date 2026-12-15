import { z } from "zod";

import type { UsersListQueryParams } from "../users.types";

export type IUserRole = Extract<
  NonNullable<NonNullable<UsersListQueryParams>["roles"]>,
  unknown[]
>[number];

export const userRoles = ["admin", "user"] satisfies IUserRole[];

export const userRoleSchema = z.enum(userRoles);

export const userRoleLabels: Record<IUserRole, string> = {
  admin: "Admin",
  superadmin: "Superadmin",
  user: "User",
};

export const userRoleItems = userRoles.map((role) => ({
  label: userRoleLabels[role],
  value: role,
}));
