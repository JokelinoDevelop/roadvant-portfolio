import { createFileRoute } from "@tanstack/react-router";

import { canManageOrganizationSettings } from "@/features/organizations/organization-permissions";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { OrganizationRequiredState } from "@/features/team/states/organization-required-state";
import { ZonesPage } from "@/features/zones/zones-page";
import { zonesQueries } from "@/features/zones/zones.queries";

export const Route = createFileRoute("/_protected/zones/")({
  component: RouteComponent,
  staticData: { crumb: "Zones" },
  loader: async ({ context }) => {
    const organizationId = context.session.activeOrganizationId;

    if (!organizationId) {
      return null;
    }

    try {
      return await context.queryClient.query(
        zonesQueries.list(organizationId, true)
      );
    } catch {
      // Keep the failed query in the cache so the page can show its retry UI.
      return null;
    }
  },
});

function RouteComponent() {
  const { activeOrganization, activeOrganizationId } = useActiveOrganization();

  return activeOrganizationId ? (
    <ZonesPage
      canManage={
        activeOrganization
          ? canManageOrganizationSettings(activeOrganization.role)
          : false
      }
      key={activeOrganizationId}
      organizationId={activeOrganizationId}
    />
  ) : (
    <OrganizationRequiredState />
  );
}
