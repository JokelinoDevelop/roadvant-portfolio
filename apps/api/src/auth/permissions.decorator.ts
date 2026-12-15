import { applyDecorators, UseGuards } from "@nestjs/common";
import {
  MemberHasPermission,
  RequireActiveOrg,
  UserHasPermission,
} from "@thallesp/nestjs-better-auth";

import { OrganizationLockGuard } from "@/core/organization-lock/organization-lock.guard";

import type { globalStatement } from "./global.permissions";
import type { organizationStatement } from "./organization.permissions";
import type { PermissionRequirement } from "./permission.types";

export type GlobalPermissionRequirement = PermissionRequirement<
  typeof globalStatement
>;

export type OrganizationPermissionRequirement = PermissionRequirement<
  typeof organizationStatement
>;

export function RequireGlobalPermissions(
  permissions: GlobalPermissionRequirement
) {
  return UserHasPermission({
    // SAFETY: PermissionRequirement restricts each resource to its declared string actions.
    permissions: permissions as Record<string, string[]>,
  });
}

/**
 * An organization-scoped endpoint: an active organization and the member
 * permissions given. Writes are also refused while the organization is
 * scheduled for deletion (`OrganizationLockGuard`).
 */
export function RequireOrganizationPermissions(
  permissions: OrganizationPermissionRequirement
) {
  return applyDecorators(
    RequireActiveOrg(),
    MemberHasPermission({
      // SAFETY: PermissionRequirement restricts each resource to its declared string actions.
      permissions: permissions as Record<string, string[]>,
    }),
    UseGuards(OrganizationLockGuard)
  );
}
