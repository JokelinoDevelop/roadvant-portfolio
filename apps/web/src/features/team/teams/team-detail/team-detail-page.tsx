import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  ArrowLeft,
  History,
  LayoutDashboard,
  Pencil,
  Trash2,
} from "lucide-react";
import { useState } from "react";

import { MoreMenuTrigger } from "@/components/app/more-menu-trigger";
import { OrganizationDate } from "@/components/app/organization-time";
import { RecordHeader } from "@/components/app/record-header";
import { RecordNotFound } from "@/components/app/record-not-found";
import { TopBar } from "@/components/app/top-bar";
import { DataTableError } from "@/components/table/data-table-error";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { isMissingRecordError } from "@/lib/missing-record";

import { DeleteTeamDialog } from "../delete-team/delete-team-dialog";
import { RenameTeamDialog } from "../rename-team/rename-team-dialog";
import { TeamActivityHistory } from "../team-activity/team-activity-history";
import { TeamCustomersCard } from "../team-customers/team-customers-card";
import { TeamMembersCard } from "../team-members/team-members-card";
import { teamsQueries } from "../teams.queries";
import type { TeamDetailTab } from "./team-detail-search";
import { isLimitedToTeams } from "./team-detail.types";
import type { TeamDetail } from "./team-detail.types";
import { TeamFacts } from "./team-facts";
import { TeamNumbers } from "./team-numbers";

type TeamDetailPageProps = {
  organizationId: string;
  teamId: string;
};

/** One team: who is on it, which customers they see through it, and its log. */
export function TeamDetailPage({
  organizationId,
  teamId,
}: TeamDetailPageProps) {
  const { data, error, isError, isPending, refetch } = useQuery(
    teamsQueries.detail(organizationId, teamId)
  );

  const notFound = isError && isMissingRecordError(error);

  return (
    <div className="bg-muted flex min-h-full flex-col">
      <TopBar
        current={data?.name}
        parent={[
          <Link key="people" to="/team">
            People
          </Link>,
          <Link key="teams" search={{ tab: "teams" }} to="/team">
            Teams
          </Link>,
        ]}
      />

      {isPending ? (
        <div className="grid gap-5 px-4 pt-5 md:px-6">
          <Skeleton className="h-52" />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
            <div className="grid gap-5">
              <Skeleton className="h-48" />
              <Skeleton className="h-48" />
            </div>
            <Skeleton className="h-80" />
          </div>
        </div>
      ) : null}

      {notFound ? <TeamNotFound /> : null}

      {isError && !notFound ? (
        <div className="p-6">
          <DataTableError
            description="Check your connection and try loading this team again."
            error={error}
            onRetry={() => {
              void refetch();
            }}
            title="Couldn't load team"
          />
        </div>
      ) : null}

      {data ? (
        <TeamDocument organizationId={organizationId} team={data} />
      ) : null}
    </div>
  );
}

type TeamDocumentProps = {
  organizationId: string;
  team: TeamDetail;
};

function TeamDocument({ organizationId, team }: TeamDocumentProps) {
  const navigate = useNavigate();
  const search = useSearch({ from: "/_protected/team/teams/$teamId" });

  const [activeDialog, setActiveDialog] = useState<"rename" | "delete" | null>(
    null
  );

  const canUpdate = useOrganizationPermission({ team: ["update"] });
  const canDelete = useOrganizationPermission({ team: ["delete"] });

  // The list carries the customer count before the team's customers load.
  const { data: teams } = useQuery(teamsQueries.list(organizationId));
  const customerCount = teams?.find(({ id }) => id === team.id)?.customerCount;

  const memberCount = team.members.length;

  // The log is for those who can change the team; a link to it shows the rest.
  const tab: TeamDetailTab = canUpdate ? search.tab : "overview";

  function showTab(next: TeamDetailTab) {
    void navigate({
      from: "/team/teams/$teamId",
      // The header stays where it is; only what is under it changes.
      resetScroll: false,
      search: { tab: next },
    });
  }

  const limitedMemberCount = team.members.filter((member) =>
    isLimitedToTeams(member)
  ).length;

  return (
    <div className="flex flex-col gap-5 px-4 pt-5 pb-10 md:px-6">
      <RecordHeader
        actions={
          <>
            {canUpdate ? (
              <Button
                onClick={() => setActiveDialog("rename")}
                variant="outline"
              >
                <Pencil aria-hidden="true" />
                Rename
              </Button>
            ) : null}
            {canDelete ? (
              <DropdownMenu>
                <MoreMenuTrigger aria-label={`More actions for ${team.name}`} />
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem
                    onClick={() => setActiveDialog("delete")}
                    variant="destructive"
                  >
                    <Trash2 aria-hidden="true" />
                    Delete team
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </>
        }
        name={team.name}
        stats={
          <TeamNumbers
            memberCount={memberCount}
            organizationId={organizationId}
            teamId={team.id}
          />
        }
        subtitle={
          <>
            Team · created <OrganizationDate value={team.createdAt} />
          </>
        }
        tabs={
          canUpdate ? (
            <Tabs
              onValueChange={(next: TeamDetailTab) => showTab(next)}
              value={tab}
            >
              <TabsList aria-label="Team's page" variant="page">
                <TabsTrigger value="overview">
                  <LayoutDashboard aria-hidden="true" />
                  Overview
                </TabsTrigger>
                <TabsTrigger value="activity">
                  <History aria-hidden="true" />
                  Activity
                </TabsTrigger>
              </TabsList>
            </Tabs>
          ) : undefined
        }
      />

      {tab === "activity" ? (
        <TeamActivityHistory organizationId={organizationId} teamId={team.id} />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21.5rem] xl:grid-cols-[minmax(0,1fr)_22.5rem]">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
            <TeamMembersCard
              canManage={canUpdate}
              members={team.members}
              organizationId={organizationId}
              team={team}
            />
            <TeamCustomersCard
              canManage={canUpdate}
              limitedMemberCount={limitedMemberCount}
              organizationId={organizationId}
              team={team}
            />
          </div>
          <TeamFacts
            organizationId={organizationId}
            onViewAllActivity={
              canUpdate ? () => showTab("activity") : undefined
            }
            team={team}
          />
        </div>
      )}

      <RenameTeamDialog
        onOpenChange={(open) => setActiveDialog(open ? "rename" : null)}
        open={activeDialog === "rename"}
        organizationId={organizationId}
        team={team}
      />
      <DeleteTeamDialog
        onDeleted={() => {
          void navigate({ search: { tab: "teams" }, to: "/team" });
        }}
        onOpenChange={(open) => setActiveDialog(open ? "delete" : null)}
        open={activeDialog === "delete"}
        organizationId={organizationId}
        team={{
          id: team.id,
          name: team.name,
          memberCount,
          customerCount: customerCount ?? 0,
        }}
      />
    </div>
  );
}

/** A team id that is malformed, deleted, or not in this organization. */
export function TeamNotFound() {
  return (
    <RecordNotFound
      action={
        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          search={{ tab: "teams" }}
          to="/team"
        >
          <ArrowLeft />
          Back to teams
        </Link>
      }
      description="This team isn't available in this organization."
      title="Team not found"
    />
  );
}
