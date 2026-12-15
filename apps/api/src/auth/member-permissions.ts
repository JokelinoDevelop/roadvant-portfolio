import type { AuthService } from "@thallesp/nestjs-better-auth";

import type { Auth } from "./auth.config";
import {
  ORGANIZATION_ROLES,
  organizationRoles,
} from "./organization.permissions";
import type { OrganizationRole } from "./organization.permissions";
import type { OrganizationPermissionRequirement } from "./permissions.decorator";

/** Answers permission questions for one member without another lookup each. */
export type MemberPermissions = (
  requirement: OrganizationPermissionRequirement
) => boolean;

function isOrganizationRole(role: string): role is OrganizationRole {
  // SAFETY: widening the role tuple to strings only lets `includes` test any string.
  return (ORGANIZATION_ROLES as readonly string[]).includes(role);
}

/**
 * The signed-in member's permissions in an organization, from one role lookup.
 * Use it when a response depends on several permissions (allowed actions,
 * carrier pay); endpoint access stays with `@RequireOrganizationPermissions`.
 * Mirrors Better Auth's own check: a comma-separated role holds a permission
 * when any of its roles does.
 */
export async function resolveMemberPermissions(
  authService: AuthService<Auth>,
  organizationId: string,
  headers: Headers
): Promise<MemberPermissions> {
  const { role } = await authService.api.getActiveMemberRole({
    headers,
    query: { organizationId },
  });

  const roles = role
    .split(",")
    .map((name) => name.trim())
    .filter(isOrganizationRole);

  return (requirement) =>
    roles.some(
      (name) =>
        // SAFETY: OrganizationPermissionRequirement restricts each resource to its declared actions.
        organizationRoles[name].authorize(
          requirement as Record<string, string[]>
        ).success
    );
}
