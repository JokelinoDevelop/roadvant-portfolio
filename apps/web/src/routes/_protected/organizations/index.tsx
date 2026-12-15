import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { OrganizationsPage } from "@/features/organizations/organizations-page";
import { organizationsQueries } from "@/features/organizations/organizations.queries";
import {
  organizationListSearchSchema,
  toOrganizationsListQuery,
} from "@/features/organizations/shared/organization-list-search";

export const Route = createFileRoute("/_protected/organizations/")({
  component: RouteComponent,
  staticData: { crumb: "Organizations" },
  validateSearch: organizationListSearchSchema,
  search: {
    middlewares: [stripSearchParams(organizationListSearchSchema.parse({}))],
  },
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.query(
        organizationsQueries.list(toOrganizationsListQuery(deps))
      ),
      // The tabs' counts are a nicety; the list renders without them.
      context.queryClient.prefetchQuery(
        organizationsQueries.viewCounts({
          createdFrom: deps.createdFrom,
          createdTo: deps.createdTo,
          search: deps.search,
        })
      ),
    ]),
});

function RouteComponent() {
  return <OrganizationsPage />;
}
