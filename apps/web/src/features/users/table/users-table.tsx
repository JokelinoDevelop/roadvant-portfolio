import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { ListCard, ListCardTabs } from "@/components/app/list-card";
import { DataTable } from "@/components/table/data-table";
import { DataTableError } from "@/components/table/data-table-error";
import { DataTablePagination } from "@/components/table/data-table-pagination";
import { DataTableSelectionBar } from "@/components/table/data-table-selection-bar";
import { TableDisplayMenu } from "@/components/table/table-display-menu";
import { useDataTable } from "@/components/table/use-data-table";
import { Button } from "@/components/ui/button";

import { DeleteUsersDialog } from "../delete-users/delete-users-dialog";
import { toUsersListQuery, userViewItems } from "../shared/user-filters";
import type { IUserView } from "../shared/user-filters";
import {
  userSortDirectionLabel,
  userSortFieldItems,
} from "../shared/user-sort";
import { usersQueries } from "../users.queries";
import type { User } from "../users.types";
import { useUsersControls } from "./use-users-controls";
import { userColumns } from "./users-columns";
import { UsersActiveFilters } from "./users-filters";

const emptyUsers: User[] = [];

type UsersTableProps = {
  onAdd: () => void;
};

/**
 * The user directory in its card: a tab per group worth a look, each with how
 * many it holds, and the rows. A row opens the user's own page.
 */
export function UsersTable({ onAdd }: UsersTableProps) {
  const { search, navigate, isDefaultSort, resetSort, updateSort } =
    useUsersControls();

  const query = useQuery(usersQueries.list(toUsersListQuery(search)));

  const { density, table } = useDataTable({
    preferenceKey: "users",
    columns: userColumns,
    data: query.data?.data ?? emptyUsers,
    rowCount: query.data?.meta.total ?? 0,
  });

  const openUser = useNavigate();
  const [deletingSelected, setDeletingSelected] = useState(false);

  const viewCounts = useQuery(
    usersQueries.viewCounts({
      createdFrom: search.createdFrom,
      createdTo: search.createdTo,
      search: search.search,
    })
  );

  const selectedUsers = table
    .getSelectedRowModel()
    .rows.map((row) => row.original);

  const total = query.data?.meta.total;
  // A page emptied by a write keeps its pagination to get back; only a view
  // with nothing in it gets the empty state.
  const empty = total === 0;

  function changeView(view: IUserView) {
    table.resetRowSelection();
    void navigate({ search: (previous) => ({ ...previous, page: 1, view }) });
  }

  return (
    <>
      <ListCard
        aria-label="Users"
        footer={
          query.isError || empty ? null : (
            <DataTablePagination noun="users" table={table} />
          )
        }
        header={
          <>
            <ListCardTabs
              items={userViewItems.map((item) => ({
                ...item,
                // The open tab's own total until every tab's count arrives.
                count:
                  viewCounts.data?.[item.value] ??
                  (item.value === search.view ? total : undefined),
              }))}
              label="User views"
              onValueChange={changeView}
              value={search.view}
            />
            <div className="ml-auto flex items-center">
              <TableDisplayMenu
                density={density}
                ordering={{
                  direction: search.sort,
                  directionLabel: userSortDirectionLabel,
                  field: search.sortBy,
                  fields: userSortFieldItems,
                  isDefault: isDefaultSort,
                  onChange: updateSort,
                  onReset: resetSort,
                }}
                table={table}
              />
            </div>
          </>
        }
      >
        <UsersActiveFilters />
        {query.isError ? (
          <div className="p-4">
            <DataTableError
              description="Try loading the user directory again."
              error={query.error}
              onRetry={() => {
                void query.refetch();
              }}
              title="Couldn't load users"
            />
          </div>
        ) : null}
        {empty ? <UsersEmptyState onAdd={onAdd} /> : null}
        {!query.isError && !empty ? (
          <div className="min-w-0 overflow-x-auto md:overflow-x-clip">
            <DataTable
              density={density.value}
              loading={query.isPending}
              // The name links to the page for keyboards; the row is a larger target.
              onRowClick={(user) => {
                void openUser({
                  params: { userId: user.id },
                  to: "/users/$userId",
                });
              }}
              stale={query.isPlaceholderData}
              stickyHeader
              table={table}
              tableClassName="min-w-2xl"
            />
          </div>
        ) : null}
      </ListCard>

      <DataTableSelectionBar noun="user" table={table}>
        <Button
          onClick={() => setDeletingSelected(true)}
          size="sm"
          variant="destructive"
        >
          <Trash2 aria-hidden="true" />
          Delete
        </Button>
      </DataTableSelectionBar>

      <DeleteUsersDialog
        onDeleted={() => table.resetRowSelection()}
        onOpenChange={setDeletingSelected}
        open={deletingSelected}
        users={selectedUsers}
      />
    </>
  );
}

type UsersEmptyStateProps = { onAdd: () => void };

function UsersEmptyState({ onAdd }: UsersEmptyStateProps) {
  const { search, navigate } = useUsersControls();

  if (search.search || search.createdFrom) {
    return (
      <EmptyState
        action={
          <Button
            onClick={() => {
              void navigate({
                search: (previous) => ({
                  ...previous,
                  createdFrom: undefined,
                  createdTo: undefined,
                  page: 1,
                  search: "",
                }),
              });
            }}
            variant="outline"
          >
            Clear search and filters
          </Button>
        }
        description="No one matches this search. Try a name or an email address."
        illustration="no-results"
        title="No matching users"
      />
    );
  }

  if (search.view === "active") {
    return (
      <EmptyState
        description="Nobody has signed in or used their session in the last 7 days."
        illustration="no-results"
        title="No one was active this week"
      />
    );
  }

  if (search.view === "banned") {
    return (
      <EmptyState
        description="People you ban show here, with the reason and how long it lasts."
        illustration="all-on-track"
        title="Nobody is banned"
      />
    );
  }

  if (search.view === "unverified") {
    return (
      <EmptyState
        description="Everyone has confirmed their email address."
        illustration="all-on-track"
        title="Every email is verified"
      />
    );
  }

  if (search.view === "admins") {
    return (
      <EmptyState
        description="No one else has platform admin rights. Give them from a user's Edit."
        illustration="no-results"
        title="No other admins"
      />
    );
  }

  return (
    <EmptyState
      action={<Button onClick={onAdd}>Add a user</Button>}
      description="People who sign up, or who you add, show here with their organizations."
      illustration="no-requests"
      title="No other users yet"
    />
  );
}
