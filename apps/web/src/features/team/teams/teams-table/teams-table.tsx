import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { DataTableError } from "@/components/table/data-table-error";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { CreateTeamDialog } from "../create-team/create-team-dialog";
import { teamsQueries } from "../teams.queries";

type TeamsTableProps = {
  organizationId: string;
};

export function TeamsTable({ organizationId }: TeamsTableProps) {
  const canCreateTeams = useOrganizationPermission({ team: ["create"] });
  const [creating, setCreating] = useState(false);

  return (
    <>
      <TeamsTableRows
        onCreate={canCreateTeams ? () => setCreating(true) : undefined}
        organizationId={organizationId}
      />
      {/* Beside the rows, not in the empty state: the first team replaces the
          empty state, and would take a dialog inside it away mid-save. */}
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

type TeamsTableRowsProps = {
  organizationId: string;
  /** Absent for a role that cannot create teams. */
  onCreate?: () => void;
};

function TeamsTableRows({ organizationId, onCreate }: TeamsTableRowsProps) {
  const { data, isPending, isError, error, refetch } = useQuery(
    teamsQueries.list(organizationId)
  );

  if (isError) {
    return (
      <div className="p-4">
        <DataTableError
          description="Something went wrong while loading the teams."
          error={error}
          onRetry={() => refetch()}
          title="Couldn't load teams"
        />
      </div>
    );
  }

  if (!isPending && data.length === 0) {
    return (
      <div className="px-4 py-16">
        <EmptyState
          action={
            onCreate ? (
              <Button onClick={onCreate}>
                <Plus aria-hidden="true" />
                New team
              </Button>
            ) : undefined
          }
          description={
            onCreate
              ? "Teams group people with the customers they work. Members set to Team customers see only their teams' customers and loads."
              : undefined
          }
          illustration="no-results"
          title="No teams yet"
        />
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Team</TableHead>
          <TableHead className="w-32 text-right">Members</TableHead>
          <TableHead className="w-32 text-right">Customers</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {isPending
          ? [0, 1, 2].map((row) => (
              <TableRow key={row}>
                <TableCell>
                  <Skeleton className="h-4 w-40" />
                </TableCell>
                <TableCell>
                  <Skeleton className="ml-auto h-4 w-8" />
                </TableCell>
                <TableCell>
                  <Skeleton className="ml-auto h-4 w-8" />
                </TableCell>
              </TableRow>
            ))
          : data.map((team) => (
              <TableRow key={team.id}>
                <TableCell>
                  <Link
                    className="font-medium underline-offset-4 hover:underline focus-visible:underline"
                    params={{ teamId: team.id }}
                    to="/team/teams/$teamId"
                  >
                    {team.name}
                  </Link>
                </TableCell>
                <TableCell className="text-right">
                  <span className="tabular-nums">{team.memberCount}</span>
                </TableCell>
                <TableCell className="text-right">
                  <span className="tabular-nums">{team.customerCount}</span>
                </TableCell>
              </TableRow>
            ))}
      </TableBody>
    </Table>
  );
}
