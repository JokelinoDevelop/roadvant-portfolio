import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { CarriersPage } from "@/features/carriers/carriers-page";
import { carriersQueries } from "@/features/carriers/carriers.queries";
import { carrierListSearchSchema } from "@/features/carriers/shared/carrier-list-search";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { OrganizationRequiredState } from "@/features/team/states/organization-required-state";

export const Route = createFileRoute("/_protected/carriers/")({
  component: RouteComponent,
  staticData: { crumb: "Carriers" },
  validateSearch: carrierListSearchSchema,
  search: {
    middlewares: [stripSearchParams(carrierListSearchSchema.parse({}))],
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    const organizationId = context.session.activeOrganizationId;

    if (!organizationId) {
      return null;
    }

    try {
      return await context.queryClient.query(
        carriersQueries.list(organizationId, deps)
      );
    } catch {
      // Keep the failed query in the cache so the page can show its retry UI.
      return null;
    }
  },
});

function RouteComponent() {
  const { activeOrganizationId } = useActiveOrganization();

  return activeOrganizationId ? (
    <CarriersPage organizationId={activeOrganizationId} />
  ) : (
    <OrganizationRequiredState />
  );
}
