import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { OrganizationRequiredState } from "@/features/team/states/organization-required-state";
import {
  TeamDetailPage,
  TeamNotFound,
} from "@/features/team/teams/team-detail/team-detail-page";
import { teamDetailSearchSchema } from "@/features/team/teams/team-detail/team-detail-search";
import { teamsQueries } from "@/features/team/teams/teams.queries";
import { isRecordId } from "@/lib/missing-record";

export const Route = createFileRoute("/_protected/team/teams/$teamId")({
  component: RouteComponent,
  staticData: { crumb: "Team details" },
  validateSearch: teamDetailSearchSchema,
  search: {
    middlewares: [stripSearchParams(teamDetailSearchSchema.parse({}))],
  },
  loader: async ({ context, params }) => {
    const organizationId = context.session.activeOrganizationId;

    if (!organizationId || !isRecordId(params.teamId)) {
      return null;
    }

    // The page renders each section's own error, so one failure hides nothing.
    await Promise.allSettled([
      context.queryClient.query(
        teamsQueries.detail(organizationId, params.teamId)
      ),
      context.queryClient.query(teamsQueries.list(organizationId)),
      // With the page, so its numbers and lists do not arrive after it.
      context.queryClient.query(
        teamsQueries.customers(organizationId, params.teamId)
      ),
      // Refused for roles that cannot change teams, who are not shown it.
      context.queryClient.prefetchInfiniteQuery(
        teamsQueries.activity(organizationId, params.teamId)
      ),
    ]);

    return null;
  },
});

function RouteComponent() {
  const { teamId } = Route.useParams();
  const { activeOrganizationId } = useActiveOrganization();

  if (!activeOrganizationId) {
    return <OrganizationRequiredState />;
  }

  if (!isRecordId(teamId)) {
    return <TeamNotFound />;
  }

  return (
    <TeamDetailPage
      key={`${activeOrganizationId}:${teamId}`}
      organizationId={activeOrganizationId}
      teamId={teamId}
    />
  );
}
