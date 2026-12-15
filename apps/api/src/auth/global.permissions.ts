import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";

export const GLOBAL_ROLES = ["admin", "user", "superadmin"] as const;

export type GlobalRole = (typeof GLOBAL_ROLES)[number];

export const globalStatement = {
  ...defaultStatements,
  organization: ["list", "create", "update", "delete"],
  membership: ["list"],
} as const;

export const globalAc = createAccessControl(globalStatement);

const applicationAdminStatements = {
  organization: ["list", "create", "update", "delete"],
  membership: ["list"],
} as const;

export const globalRoles = {
  admin: globalAc.newRole({
    ...adminAc.statements,
    ...applicationAdminStatements,
  }),
  superadmin: globalAc.newRole({
    ...adminAc.statements,
    ...applicationAdminStatements,
  }),
  user: globalAc.newRole({}),
};
