import { roleAlwaysSeesAllCustomers } from "@roadvant/shared/teams";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Plus, UsersRound } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { Callout } from "@/components/app/callout";
import { RecordHeading } from "@/components/app/record-heading";
import { TopBar } from "@/components/app/top-bar";
import { TableDisplayMenu } from "@/components/table/table-display-menu";
import { TableSearch } from "@/components/table/table-search";
import { Button } from "@/components/ui/button";
import { Tabs, TabsCount, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { PendingInvitationsCard } from "./invitations/pending-invitations-card";
import { useCanManageInvitations } from "./invitations/use-can-manage-invitations";
import { InviteMemberDialog } from "./invite-member/invite-member-dialog";
import { TeamMembersTable, useMembersTable } from "./members/members-table";
import { teamQueries } from "./team.queries";
import type { TeamMember } from "./team.types";
import { CreateTeamDialog } from "./teams/create-team/create-team-dialog";
import { TeamsTable } from "./teams/teams-table/teams-table";
import { teamsQueries } from "./teams/teams.queries";

type TeamPageProps = {
  organizationId: string;
};

type TeamTab = "members" | "teams" | "invitations";

/** Members set to Team customers who are on no team, so see no customers. */
function membersSeeingNothing(members: readonly TeamMember[]) {
  return members.filter(
    (member) =>
      member.role !== null &&
      !roleAlwaysSeesAllCustomers(member.role) &&
      member.customerAccess === "teams" &&
      member.teams.length === 0
  ).length;
}

function countLabel(count: number, noun: string) {
  return `${count} ${count === 1 ? noun : `${noun}s`}`;
}

export function TeamPage({ organizationId }: TeamPageProps) {
  const canManageInvitations = useCanManageInvitations();
  const canCreateTeams = useOrganizationPermission({ team: ["create"] });

  const { tab, ...membersParams } = useSearch({
    from: "/_protected/team/",
  });

  const navigate = useNavigate({ from: "/team/" });

  const invitationsQuery = useQuery({
    ...teamQueries.listInvitationsOfActiveOrg(organizationId),
    enabled: canManageInvitations,
  });

  const membersQuery = useQuery(
    teamQueries.listMembersOfActiveOrg(organizationId, membersParams)
  );

  const teamsQuery = useQuery(teamsQueries.list(organizationId));

  const membersTotal = membersQuery.data?.meta.total;
  const teamsTotal = teamsQuery.data?.length;
  const seeingNothing = membersSeeingNothing(membersQuery.data?.data ?? []);

  const { table: membersTable, density } = useMembersTable(
    membersQuery,
    teamsTotal === 0
  );

  const currentTab =
    tab === "invitations" && !canManageInvitations ? "members" : tab;

  function setActiveTab(nextTab: TeamTab) {
    void navigate({
      search: (prev) => ({ ...prev, tab: nextTab }),
    });
  }

  const meta =
    membersTotal === undefined || teamsTotal === undefined
      ? null
      : `${countLabel(membersTotal, "member")} · ${countLabel(teamsTotal, "team")}`;

  return (
    <div className="bg-muted flex min-h-full flex-col">
      <TopBar />
      <div className="flex flex-1 flex-col gap-4 px-4 pt-5 pb-8 md:px-6">
        <RecordHeading
          actions={
            <TeamHeaderActions
              canCreateTeams={canCreateTeams}
              canManageInvitations={canManageInvitations}
              organizationId={organizationId}
              tab={currentTab}
            />
          }
          meta={meta ?? <span className="h-5" />}
          title="People"
        />

        {seeingNothing > 0 ? (
          <SeeingNothingCallout
            canCreateTeams={canCreateTeams}
            count={seeingNothing}
            onOpenTeams={() => setActiveTab("teams")}
            onTeamsTab={currentTab === "teams"}
            organizationId={organizationId}
            teamsTotal={teamsTotal}
          />
        ) : null}

        <section
          aria-label="People and teams"
          className="bg-card shadow-card flex min-w-0 flex-col overflow-clip rounded-2xl border"
        >
          <TeamTabs
            actions={
              currentTab === "members" ? (
                <TableDisplayMenu density={density} table={membersTable} />
              ) : null
            }
            counts={{
              invitations: invitationsQuery.data?.length,
              members: membersTotal,
              teams: teamsTotal,
            }}
            onValueChange={setActiveTab}
            showInvitations={canManageInvitations}
            value={currentTab}
          />
          {currentTab === "invitations" ? (
            <PendingInvitationsCard organizationId={organizationId} />
          ) : null}
          {currentTab === "teams" ? (
            <TeamsTable organizationId={organizationId} />
          ) : null}
          {currentTab === "members" ? (
            <TeamMembersTable
              density={density.value}
              onClearSearch={
                membersParams.search
                  ? () => {
                      void navigate({
                        search: (prev) => ({
                          ...prev,
                          search: undefined,
                          page: 1,
                        }),
                      });
                    }
                  : undefined
              }
              membersQuery={membersQuery}
              table={membersTable}
            />
          ) : null}
        </section>
      </div>
    </div>
  );
}

type TeamTabsProps = {
  value: TeamTab;
  counts: Record<TeamTab, number | undefined>;
  showInvitations: boolean;
  onValueChange: (tab: TeamTab) => void;
  /** The open tab's own controls, at the header's right. */
  actions: ReactNode;
};

const tabLabels: Record<TeamTab, string> = {
  invitations: "Invitations",
  members: "Members",
  teams: "Teams",
};

/** Members, Teams and, for those who send them, Invitations, with counts. */
function TeamTabs({
  value,
  counts,
  showInvitations,
  onValueChange,
  actions,
}: TeamTabsProps) {
  const tabs: TeamTab[] = showInvitations
    ? ["members", "teams", "invitations"]
    : ["members", "teams"];

  return (
    <div className="flex items-center gap-3 border-b px-5">
      <Tabs className="min-w-0 flex-1" value={value}>
        <TabsList aria-label="Team views" variant="line">
          {tabs.map((tab) => (
            <TabsTrigger
              key={tab}
              onClick={() => onValueChange(tab)}
              value={tab}
            >
              {tabLabels[tab]}{" "}
              {counts[tab] === undefined ? null : (
                <TabsCount>{counts[tab]}</TabsCount>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {actions}
    </div>
  );
}

type TeamHeaderActionsProps = {
  tab: TeamTab;
  organizationId: string;
  canCreateTeams: boolean;
  canManageInvitations: boolean;
};

/** Search on Members; New team on Teams; Invite member elsewhere. */
function TeamHeaderActions({
  tab,
  organizationId,
  canCreateTeams,
  canManageInvitations,
}: TeamHeaderActionsProps) {
  if (tab === "teams") {
    return canCreateTeams ? (
      <CreateTeamDialog organizationId={organizationId} />
    ) : null;
  }

  return (
    <>
      {tab === "members" ? (
        <TableSearch className="sm:w-80" placeholder="Filter members…" />
      ) : null}
      {canManageInvitations ? (
        <InviteMemberDialog organizationId={organizationId} />
      ) : null}
    </>
  );
}

type SeeingNothingCalloutProps = {
  count: number;
  teamsTotal: number | undefined;
  organizationId: string;
  canCreateTeams: boolean;
  /** The Teams tab is open, and already offers New team itself. */
  onTeamsTab: boolean;
  onOpenTeams: () => void;
};

/** Members who see no customers, and the fix: a first team, or the teams. */
function SeeingNothingCallout({
  count,
  teamsTotal,
  organizationId,
  canCreateTeams,
  onTeamsTab,
  onOpenTeams,
}: SeeingNothingCalloutProps) {
  const noTeams = teamsTotal === 0;

  const [creating, setCreating] = useState(false);

  const createTeam = (
    <Button onClick={() => setCreating(true)}>
      <Plus aria-hidden="true" />
      New team
    </Button>
  );

  const openTeams = (
    <Button onClick={onOpenTeams} variant="outline">
      <UsersRound aria-hidden="true" />
      Open teams
    </Button>
  );

  const fix = noTeams && canCreateTeams ? createTeam : openTeams;

  return (
    <>
      <Callout
        action={onTeamsTab ? null : fix}
        title={`${countLabel(count, "member")} cannot see any customers yet`}
      >
        Members set to Team customers see only the customers of a team they are
        on
        {noTeams ? ", and no teams exist yet." : "."}
      </Callout>
      {/* Beside the callout, not in its action: the first team swaps New team
          for Open teams, and would take a dialog inside it away mid-save. */}
      {canCreateTeams ? (
        <CreateTeamDialog
          onOpenChange={setCreating}
          open={creating}
          organizationId={organizationId}
        />
      ) : null}
    </>
  );
}
