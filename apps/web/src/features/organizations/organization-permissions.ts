import type { FindLoggedInUserOrganizationsResponseDtoOutput } from "@roadvant/api-client";
import { useQuery } from "@tanstack/react-query";

import { authQueries } from "@/features/auth/auth.queries";
import { authClient } from "@/lib/better-auth/auth-client";

import { organizationsQueries } from "./organizations.queries";

type OrganizationRole =
  FindLoggedInUserOrganizationsResponseDtoOutput[number]["role"];

/** A permission requirement in the shape the API's role definitions use. */
export type OrganizationPermissions = Parameters<
  typeof authClient.organization.checkRolePermission
>[0]["permissions"];

/** Whether a role holds every action asked for, from the shared role definitions. */
export function roleHasPermissions(
  role: OrganizationRole,
  permissions: OrganizationPermissions
) {
  return authClient.organization.checkRolePermission({ permissions, role });
}

/**
 * The signed-in member's role in the active organization. The protected
 * route's `beforeLoad` caches the session and organizations before any page
 * renders, so this never fetches or suspends; undefined without an active
 * organization.
 */
export function useActiveOrganizationRole(): OrganizationRole | undefined {
  const { data: activeOrganizationId } = useQuery({
    ...authQueries.session(),
    enabled: false,
    select: (session) => session.data?.session.activeOrganizationId ?? null,
  });

  const { data: role } = useQuery({
    ...organizationsQueries.listLoggedInUserOrganizations(),
    enabled: false,
    select: (organizations) =>
      organizations.find(({ id }) => id === activeOrganizationId)?.role,
  });

  return role;
}

/**
 * Whether the active role holds the permissions, to hide controls the role
 * cannot use. The API checks again on every request; without an active
 * organization nothing is allowed.
 */
export function useOrganizationPermission(
  permissions: OrganizationPermissions
) {
  const role = useActiveOrganizationRole();

  return role ? roleHasPermissions(role, permissions) : false;
}

export function canManageOrganizationInvitations(role: OrganizationRole) {
  return roleHasPermissions(role, {
    invitation: ["list", "create", "cancel"],
  });
}

/** Owners and managers may rename the organization and change its time zone. */
export function canManageOrganizationSettings(role: OrganizationRole) {
  return roleHasPermissions(role, { organization: ["update"] });
}

/** Only owners may export the organization's data or delete it. */
export function canDeleteOrganization(role: OrganizationRole) {
  return roleHasPermissions(role, { organization: ["delete"] });
}
