import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { z } from "zod";

import { canManageOrganizationInvitations } from "@/features/organizations/organization-permissions";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { organizationsQueries } from "@/features/organizations/organizations.queries";
import { OrganizationRequiredState } from "@/features/team/states/organization-required-state";
import { TeamRouteError } from "@/features/team/states/team-route-error";
import { TeamPage } from "@/features/team/team-page";
import { teamQueries } from "@/features/team/team.queries";
import { teamsQueries } from "@/features/team/teams/teams.queries";

const searchSchema = z.object({
  search: z.string().default(""),
  page: z.coerce.number().default(1),
  pageSize: z.coerce.number().default(10),
  tab: z.enum(["members", "teams", "invitations"]).default("members"),
});

export const Route = createFileRoute("/_protected/team/")({
  component: TeamRoute,
  errorComponent: TeamRouteError,
  staticData: { crumb: "People" },
  validateSearch: searchSchema,
  search: {
    middlewares: [stripSearchParams(searchSchema.parse({}))],
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    const { activeOrganizationId } = context.session;

    if (!activeOrganizationId) {
      return null;
    }

    const { tab: _tab, ...membersParams } = deps;

    const organizations = await context.queryClient.query(
      organizationsQueries.listLoggedInUserOrganizations()
    );

    const activeOrganization = organizations.find(
      (organization) => organization.id === activeOrganizationId
    );

    await Promise.all([
      context.queryClient.query(
        teamQueries.listMembersOfActiveOrg(activeOrganizationId, membersParams)
      ),
      context.queryClient.query(teamsQueries.list(activeOrganizationId)),
    ]);

    if (
      activeOrganization &&
      canManageOrganizationInvitations(activeOrganization.role)
    ) {
      await context.queryClient.query(
        teamQueries.listInvitationsOfActiveOrg(activeOrganizationId)
      );
    }

    return null;
  },
});

function TeamRoute() {
  const { activeOrganizationId } = useActiveOrganization();

  if (!activeOrganizationId) {
    return <OrganizationRequiredState />;
  }

  return (
    <TeamPage
      key={activeOrganizationId}
      organizationId={activeOrganizationId}
    />
  );
}
