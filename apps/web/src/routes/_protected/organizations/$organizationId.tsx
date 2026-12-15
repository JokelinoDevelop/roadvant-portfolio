import { createFileRoute } from "@tanstack/react-router";

import { organizationsQueries } from "@/features/organizations/organizations.queries";
import {
  OrganizationNotFound,
  OrganizationOverviewPage,
} from "@/features/organizations/overview/organization-overview-page";
import { isRecordId } from "@/lib/missing-record";

export const Route = createFileRoute(
  "/_protected/organizations/$organizationId"
)({
  component: RouteComponent,
  staticData: { crumb: "Organization details" },
  loader: async ({ context, params }) => {
    if (!isRecordId(params.organizationId)) {
      return null;
    }

    // The page shows its own error, so a failed load must not throw here.
    await Promise.allSettled([
      context.queryClient.query(
        organizationsQueries.overview(params.organizationId)
      ),
    ]);

    return null;
  },
});

function RouteComponent() {
  const { organizationId } = Route.useParams();

  if (!isRecordId(organizationId)) {
    return <OrganizationNotFound />;
  }

  return (
    <OrganizationOverviewPage
      key={organizationId}
      organizationId={organizationId}
    />
  );
}
