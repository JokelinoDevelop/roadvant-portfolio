import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { EmptyState } from "@/components/app/empty-state";
import { ListCard, ListCardTabs } from "@/components/app/list-card";
import { DataTable } from "@/components/table/data-table";
import { DataTableError } from "@/components/table/data-table-error";
import { DataTablePagination } from "@/components/table/data-table-pagination";
import { TableDisplayMenu } from "@/components/table/table-display-menu";
import { useDataTable } from "@/components/table/use-data-table";
import { Button } from "@/components/ui/button";

import { rosterDriversQueries } from "../roster-drivers.queries";
import type { RosterDriverListItem } from "../roster-drivers.types";
import { availabilityLabels } from "../shared/roster-driver-availability";
import {
  rosterDriverSortDefaultDirection,
  rosterDriverSortDirectionLabel,
  rosterDriverSortFieldItems,
} from "../shared/roster-driver-list-search";
import type {
  RosterDriverListSearch,
  RosterDriverSortField,
} from "../shared/roster-driver-list-search";
import { rosterDriversColumns } from "./roster-drivers-columns";

const emptyDrivers: RosterDriverListItem[] = [];

/** The tabs: every availability, then the archived roster. */
export type DriverView = RosterDriverListSearch["availability"] | "archived";

export const driverViews: { value: DriverView; label: string }[] = [
  { value: "all", label: "All" },
  { value: "on_load", label: availabilityLabels.on_load },
  { value: "free", label: availabilityLabels.free },
  { value: "pending_request", label: availabilityLabels.pending_request },
  { value: "archived", label: "Archived" },
];

type RosterDriversTableProps = {
  organizationId: string;
  search: RosterDriverListSearch;
  view: DriverView;
  onViewChange: (view: DriverView) => void;
  /** Absent for a role that cannot add drivers. */
  onAdd?: () => void;
  onClearFilters: () => void;
};

export function RosterDriversTable({
  organizationId,
  search,
  view,
  onViewChange,
  onAdd,
  onClearFilters,
}: RosterDriversTableProps) {
  const query = useQuery(rosterDriversQueries.list(organizationId, search));
  const navigate = useNavigate();

  const { density, table } = useDataTable({
    preferenceKey: "roster-drivers",
    columns: rosterDriversColumns,
    data: query.data?.data ?? emptyDrivers,
    rowCount: query.data?.meta.total ?? 0,
  });

  const viewCounts = useQuery(
    rosterDriversQueries.viewCounts(organizationId, search.search)
  );

  function orderBy(sortBy: RosterDriverSortField, sort: "asc" | "desc") {
    void navigate({
      search: (previous) => ({
        ...previous,
        page: 1,
        // A newly picked field starts in its natural direction.
        sort:
          sortBy === search.sortBy
            ? sort
            : rosterDriverSortDefaultDirection(sortBy),
        sortBy,
      }),
      to: ".",
    });
  }

  const tabs = (
    <>
      <ListCardTabs
        items={driverViews.map((item) => ({
          ...item,
          // The open tab's own total until every tab's count arrives.
          count:
            viewCounts.data?.[item.value] ??
            (item.value === view ? query.data?.meta.total : undefined),
        }))}
        label="Driver views"
        onValueChange={onViewChange}
        value={view}
      />
      <div className="ml-auto flex items-center">
        <TableDisplayMenu
          density={density}
          ordering={{
            direction: search.sort,
            directionLabel: rosterDriverSortDirectionLabel,
            field: search.sortBy,
            fields: rosterDriverSortFieldItems,
            hint: "Drivers with no on-time figure yet come last.",
            isDefault: search.sortBy === "name" && search.sort === "asc",
            onChange: orderBy,
            onReset: () => orderBy("name", "asc"),
          }}
          table={table}
        />
      </div>
    </>
  );

  const empty = query.data?.data.length === 0;

  if (query.isError) {
    return (
      <ListCard aria-label="Drivers" header={tabs}>
        <div className="p-4">
          <DataTableError
            title="Unable to load drivers"
            description="Try loading your drivers again."
            error={query.error}
            onRetry={() => {
              void query.refetch();
            }}
          />
        </div>
      </ListCard>
    );
  }

  return (
    <ListCard
      aria-label="Drivers"
      footer={
        empty ? null : <DataTablePagination table={table} noun="drivers" />
      }
      header={tabs}
    >
      {empty ? (
        <DriversEmptyState
          onAdd={onAdd}
          onClearFilters={onClearFilters}
          search={search}
        />
      ) : (
        <div className="@container/drivers min-w-0 overflow-x-auto md:overflow-x-clip">
          <DataTable
            table={table}
            // The name links to the page for keyboards; the row is a larger target.
            onRowClick={(driver) => {
              void navigate({
                params: { rosterDriverId: driver.id },
                to: "/drivers/$rosterDriverId",
              });
            }}
            density={density.value}
            loading={query.isPending}
            stale={query.isPlaceholderData}
            stickyHeader
            tableClassName="min-w-xl"
          />
        </div>
      )}
    </ListCard>
  );
}

type DriversEmptyStateProps = {
  search: RosterDriverListSearch;
  onAdd?: () => void;
  onClearFilters: () => void;
};

export function DriversEmptyState({
  search,
  onAdd,
  onClearFilters,
}: DriversEmptyStateProps) {
  if (search.search || search.availability !== "all") {
    return (
      <EmptyState
        action={
          <Button onClick={onClearFilters} variant="outline">
            Show all drivers
          </Button>
        }
        description="Try another search or clear the filters."
        illustration="no-results"
        title="No matching drivers"
      />
    );
  }

  if (search.archived) {
    return (
      <EmptyState
        description="Drivers you archive keep their past loads and show here."
        illustration="no-requests"
        title="No archived drivers"
      />
    );
  }

  return (
    <EmptyState
      action={
        onAdd ? <Button onClick={onAdd}>Add your first driver</Button> : null
      }
      description="Add the drivers who run your trucks. You can then give them loads and follow them on the map."
      illustration="no-requests"
      title="No drivers yet"
    />
  );
}
