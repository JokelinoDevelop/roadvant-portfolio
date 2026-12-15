import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { AnalyticsPage } from "@/features/analytics/analytics-page";
import { analyticsQueries } from "@/features/analytics/analytics.queries";
import { resolveAnalyticsRange } from "@/features/analytics/shared/analytics-range";
import { analyticsSearchSchema } from "@/features/analytics/shared/analytics-search";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { organizationsQueries } from "@/features/organizations/organizations.queries";
import { OrganizationRequiredState } from "@/features/team/states/organization-required-state";

export const Route = createFileRoute("/_protected/analytics/")({
  component: RouteComponent,
  staticData: { crumb: "Analytics" },
  validateSearch: analyticsSearchSchema,
  search: {
    middlewares: [stripSearchParams(analyticsSearchSchema.parse({}))],
  },
  // The range alone picks the report; the chart metric and the table grouping
  // change the view without loading anything.
  loaderDeps: ({ search: { range, from, to } }) => ({ range, from, to }),
  loader: async ({ context, deps }) => {
    const organizationId = context.session.activeOrganizationId;

    if (!organizationId) {
      return null;
    }

    try {
      const organizations = await context.queryClient.query(
        organizationsQueries.listLoggedInUserOrganizations()
      );

      const organization = organizations.find(
        ({ id }) => id === organizationId
      );

      if (!organization) {
        return null;
      }

      const range = resolveAnalyticsRange(
        deps,
        organization.timeZone,
        new Date()
      );

      // Returned so the page renders the range this loader fetched instead of
      // re-reading the clock, which could cross midnight between server and client.
      await context.queryClient.query(
        analyticsQueries.report(organizationId, range)
      );

      return { range };
    } catch {
      return null;
    }
  },
});

function RouteComponent() {
  const { activeOrganization } = useActiveOrganization();
  const loaderData = Route.useLoaderData();

  return activeOrganization ? (
    <AnalyticsPage
      key={activeOrganization.id}
      loadedRange={loaderData?.range ?? null}
      organizationId={activeOrganization.id}
      timeZone={activeOrganization.timeZone}
    />
  ) : (
    <OrganizationRequiredState />
  );
}
