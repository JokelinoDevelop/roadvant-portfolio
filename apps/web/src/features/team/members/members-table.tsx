import type { ListOrganizationMembersResponseOutput } from "@roadvant/api-client";
import type { UseQueryResult } from "@tanstack/react-query";
import type { Table } from "@tanstack/react-table";
import { useMemo } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { DataTable } from "@/components/table/data-table";
import { DataTableError } from "@/components/table/data-table-error";
import { DataTablePagination } from "@/components/table/data-table-pagination";
import { useDataTable } from "@/components/table/use-data-table";
import { Button } from "@/components/ui/button";

import type { TeamMember } from "../team.types";
import { membersColumns } from "./members-columns";

type MembersQuery = UseQueryResult<ListOrganizationMembersResponseOutput>;

const emptyMembers: TeamMember[] = [];

/**
 * The members table, made by the page so its Display menu can sit in the
 * card's header beside the tabs. With no teams in the organization the Teams
 * column would be a dash on every row, so it is left out.
 */
export function useMembersTable(
  membersQuery: MembersQuery,
  organizationHasNoTeams: boolean
) {
  const columns = useMemo(
    () =>
      organizationHasNoTeams
        ? membersColumns.filter((column) => column.id !== "Teams")
        : membersColumns,
    [organizationHasNoTeams]
  );

  return useDataTable({
    preferenceKey: "members",
    columns,
    data: membersQuery.data?.data ?? emptyMembers,
    rowCount: membersQuery.data?.meta.total ?? 0,
  });
}

type TeamMembersTableProps = {
  onClearSearch?: () => void;
  density: "comfortable" | "compact";
  membersQuery: MembersQuery;
  table: Table<TeamMember>;
};

export function TeamMembersTable({
  density,
  onClearSearch,
  membersQuery,
  table,
}: TeamMembersTableProps) {
  const { isPending, isError, error, refetch } = membersQuery;

  return isError ? (
    <div className="p-4">
      <DataTableError
        description="Something went wrong while loading the team members directory."
        error={error}
        onRetry={() => refetch()}
        title="Couldn't load team members"
      />
    </div>
  ) : (
    <>
      <div className="@container min-w-0 overflow-x-auto">
        <DataTable
          density={density}
          emptyMessage={
            onClearSearch ? (
              <EmptyState
                illustration="no-results"
                title="No matching members"
                description="Try another name or clear your search."
                action={
                  <Button variant="outline" onClick={onClearSearch}>
                    Clear search
                  </Button>
                }
              />
            ) : (
              "No members on this page"
            )
          }
          loading={isPending}
          table={table}
          // Joined steps aside below xl, so a tablet fits without scrolling.
          tableClassName="min-w-2xl"
        />
      </div>
      <footer className="border-t px-5">
        <DataTablePagination noun="members" table={table} />
      </footer>
    </>
  );
}
