import { useSuspenseQueries } from "@tanstack/react-query";

import { authQueries } from "@/features/auth/auth.queries";
import { organizationsQueries } from "@/features/organizations/organizations.queries";

export function useActiveOrganization() {
  const [{ data: session }, { data: organizations }] = useSuspenseQueries({
    queries: [
      authQueries.session(),
      organizationsQueries.listLoggedInUserOrganizations(),
    ],
  });

  const activeOrganizationId = session?.data?.session.activeOrganizationId;

  // Put the active organization at the first place (top)
  const sortedOrganizations = organizations.toSorted((a, b) => {
    if (a.id === activeOrganizationId) {
      return -1;
    }

    if (b.id === activeOrganizationId) {
      return 1;
    }

    return 0;
  });

  return {
    activeOrganization: organizations?.find(
      (organization) => organization.id === activeOrganizationId
    ),
    activeOrganizationId,
    organizations: sortedOrganizations,
  };
}
