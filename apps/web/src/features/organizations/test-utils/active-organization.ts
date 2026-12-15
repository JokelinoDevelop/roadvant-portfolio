import type { QueryClient } from "@tanstack/react-query";

import { authKeys } from "@/features/auth/auth.queries";

import type { roleHasPermissions } from "../organization-permissions";
import { organizationsKeys } from "../organizations.queries";

type OrganizationRole = Parameters<typeof roleHasPermissions>[0];

type ActiveOrganization = {
  id: string;
  role?: OrganizationRole;
  timeZone?: string;
};

/**
 * Caches what the protected route loads before a page renders: a session whose
 * active organization is `id`, where the signed-in member holds `role` (owner
 * unless a test narrows it) and records read in `timeZone`.
 */
export function seedActiveOrganization(
  queryClient: QueryClient,
  { id, role = "owner", timeZone = "UTC" }: ActiveOrganization
) {
  queryClient.setQueryData(authKeys.session(), {
    data: { session: { activeOrganizationId: id } },
    error: null,
  });

  queryClient.setQueryData(organizationsKeys.loggedInUserOrganizations(), [
    { id, role, timeZone },
  ]);
}
