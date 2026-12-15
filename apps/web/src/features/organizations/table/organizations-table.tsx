import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";

import { EmptyState } from "@/components/app/empty-state";
import { ListCard, ListCardTabs } from "@/components/app/list-card";
import { DataTable } from "@/components/table/data-table";
import type { DataTableRowGroup } from "@/components/table/data-table";
import { DataTableError } from "@/components/table/data-table-error";
import { DataTablePagination } from "@/components/table/data-table-pagination";
import { TableDisplayMenu } from "@/components/table/table-display-menu";
import { useDataTable } from "@/components/table/use-data-table";
import { Button } from "@/components/ui/button";

import { organizationsQueries } from "../organizations.queries";
import type { Organization } from "../organizations.types";
import { toOrganizationsListQuery } from "../shared/organization-list-search";
import { organizationColumns } from "./organizations-columns";
import { OrganizationsActiveFilters } from "./organizations-filters";
import { useOrganizationsOrdering } from "./use-organizations-ordering";

const emptyOrganizations: Organization[] = [];

type OrganizationView = "all" | "deleting";

type OrganizationsTableProps = {
  onCreate: () => void;
};

/**
 * Every organization in its card, with how big and how busy each is, and a
 * tab for the ones an owner has scheduled for deletion.
 */
export function OrganizationsTable({ onCreate }: OrganizationsTableProps) {
  const search = useSearch({ from: "/_protected/organizations/" });
  const navigate = useNavigate({ from: "/organizations/" });

  const query = useQuery(
    organizationsQueries.list(toOrganizationsListQuery(search))
  );

  const { density, table } = useDataTable({
    preferenceKey: "organizations",
    columns: organizationColumns,
    data: query.data?.data ?? emptyOrganizations,
    rowCount: query.data?.meta.total ?? 0,
  });

  const viewCounts = useQuery(
    organizationsQueries.viewCounts({
      createdFrom: search.createdFrom,
      createdTo: search.createdTo,
      search: search.search,
    })
  );

  const ordering = useOrganizationsOrdering();

  const view: OrganizationView = search.deleting ? "deleting" : "all";

  const rowGroup = rowGroupFor(view, query.data?.data ?? emptyOrganizations);
  const total = query.data?.meta.total;
  // A page emptied by a write keeps its pagination to get back; only a view
  // with nothing in it gets the empty state.
  const empty = total === 0;

  return (
    <ListCard
      aria-label="Organizations"
      footer={
        query.isError || empty ? null : (
          <DataTablePagination noun="organizations" table={table} />
        )
      }
      header={
        <>
          <ListCardTabs
            items={organizationTabItems(view, total, viewCounts.data)}
            label="Organization views"
            onValueChange={(next: OrganizationView) => {
              void navigate({
                search: (previous) => ({
                  ...previous,
                  deleting: next === "deleting",
                  page: 1,
                }),
              });
            }}
            value={view}
          />
          <div className="ml-auto flex items-center">
            <TableDisplayMenu
              density={density}
              ordering={ordering}
              table={table}
            />
          </div>
        </>
      }
    >
      <OrganizationsActiveFilters />
      {query.isError ? (
        <div className="p-4">
          <DataTableError
            description="Try loading the organizations again."
            error={query.error}
            onRetry={() => {
              void query.refetch();
            }}
            title="Couldn't load organizations"
          />
        </div>
      ) : null}
      {empty ? (
        <OrganizationsEmptyState
          onClearSearch={() => {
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
          onCreate={onCreate}
          searching={Boolean(search.search || search.createdFrom)}
          view={view}
        />
      ) : null}
      {!query.isError && !empty ? (
        <div className="min-w-0 overflow-x-auto md:overflow-x-clip">
          <DataTable
            density={density.value}
            loading={query.isPending}
            // The name links to the page for keyboards; the row is a larger target.
            onRowClick={(organization) => {
              void navigate({
                params: { organizationId: organization.id },
                to: "/organizations/$organizationId",
              });
            }}
            rowGroup={rowGroup}
            stale={query.isPlaceholderData}
            stickyHeader
            table={table}
            tableClassName="min-w-2xl"
          />
        </div>
      ) : null}
    </ListCard>
  );
}

type OrganizationViewCounts = { all: number; deleting: number };

/** Both tabs with their counts; the open tab's own total until both arrive. */
function organizationTabItems(
  view: OrganizationView,
  total: number | undefined,
  counts: OrganizationViewCounts | undefined
) {
  return [
    {
      count: counts?.all ?? (view === "all" ? total : undefined),
      label: "All",
      value: "all" as const,
    },
    {
      count: counts?.deleting ?? (view === "deleting" ? total : undefined),
      label: "Deleting",
      value: "deleting" as const,
    },
  ];
}

/**
 * Group headers for the All view when it mixes in organizations being
 * deleted. The API lists those last, so they form one group.
 */
function rowGroupFor(view: OrganizationView, organizations: Organization[]) {
  const mixesDeleting = organizations.some(
    (organization) => organization.deletionScheduledFor
  );

  return view === "all" && mixesDeleting ? organizationRowGroup : undefined;
}

/** "Active" above the organizations in use, "Being deleted" above the rest. */
function organizationRowGroup(organization: Organization): DataTableRowGroup {
  return organization.deletionScheduledFor
    ? { header: "Being deleted", id: "deleting" }
    : { header: "Active", id: "active" };
}

type OrganizationsEmptyStateProps = {
  view: OrganizationView;
  searching: boolean;
  onClearSearch: () => void;
  onCreate: () => void;
};

function OrganizationsEmptyState({
  view,
  searching,
  onClearSearch,
  onCreate,
}: OrganizationsEmptyStateProps) {
  if (searching) {
    return (
      <EmptyState
        action={
          <Button onClick={onClearSearch} variant="outline">
            Clear search and filters
          </Button>
        }
        description="No organization matches this search. Try a different name or date range."
        illustration="no-results"
        title="No matching organizations"
      />
    );
  }

  if (view === "deleting") {
    return (
      <EmptyState
        description="No owner has asked to delete their organization. Requests show here until the data is erased."
        illustration="all-on-track"
        title="Nothing scheduled for deletion"
      />
    );
  }

  return (
    <EmptyState
      action={<Button onClick={onCreate}>Create an organization</Button>}
      description="Organizations are the companies on Roadvant. Create one for an owner, or let them sign up and create their own."
      illustration="no-requests"
      title="No organizations yet"
    />
  );
}
