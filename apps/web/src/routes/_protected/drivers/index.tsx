import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { RosterDriversPage } from "@/features/roster-drivers/roster-drivers-page";
import { rosterDriversQueries } from "@/features/roster-drivers/roster-drivers.queries";
import {
  rosterDriverListSearchSchema,
  rosterDriverMapSearch,
} from "@/features/roster-drivers/shared/roster-driver-list-search";
import { OrganizationRequiredState } from "@/features/team/states/organization-required-state";

export const Route = createFileRoute("/_protected/drivers/")({
  component: RouteComponent,
  staticData: { crumb: "Drivers" },
  validateSearch: rosterDriverListSearchSchema,
  search: {
    middlewares: [stripSearchParams(rosterDriverListSearchSchema.parse({}))],
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    const organizationId = context.session.activeOrganizationId;

    if (!organizationId) {
      return null;
    }

    const onMap = deps.layout === "map";

    // Each part shows its own error, so one failure must not hide the rest;
    // the failed query stays in the cache for the page's retry.
    await Promise.allSettled([
      context.queryClient.query(
        rosterDriversQueries.list(
          organizationId,
          onMap ? rosterDriverMapSearch(deps) : deps
        )
      ),
      // The tabs' counts are a nicety; the list renders without them.
      context.queryClient.prefetchQuery(
        rosterDriversQueries.viewCounts(organizationId, deps.search)
      ),
      // Where each driver is, for the Location column and the map.
      ...(deps.archived && !onMap
        ? []
        : [
            context.queryClient.query(
              rosterDriversQueries.positions(organizationId)
            ),
          ]),
    ]);

    return null;
  },
});

function RouteComponent() {
  const { activeOrganizationId } = useActiveOrganization();

  return activeOrganizationId ? (
    <RosterDriversPage organizationId={activeOrganizationId} />
  ) : (
    <OrganizationRequiredState />
  );
}
