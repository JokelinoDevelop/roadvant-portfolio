import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { ListCard, ListCardTabs } from "@/components/app/list-card";
import { DataTable } from "@/components/table/data-table";
import { DataTableError } from "@/components/table/data-table-error";
import { DataTablePagination } from "@/components/table/data-table-pagination";
import { TableDisplayMenu } from "@/components/table/table-display-menu";
import { useDataTable } from "@/components/table/use-data-table";
import { Button } from "@/components/ui/button";

import { carriersQueries } from "../carriers.queries";
import type { CarrierListItem } from "../carriers.types";
import {
  carrierSortDefaultDirection,
  carrierSortDirectionLabel,
  carrierSortFieldItems,
} from "../shared/carrier-list-search";
import type {
  CarrierListSearch,
  CarrierSortField,
} from "../shared/carrier-list-search";
import { carriersColumns } from "./carriers-columns";

const emptyCarriers: CarrierListItem[] = [];

/** The tabs: every status, then the archived directory. */
export type CarrierView = CarrierListSearch["status"] | "archived";

const carrierViews: { value: CarrierView; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "blocked", label: "Blocked" },
  { value: "archived", label: "Archived" },
];

type CarriersTableProps = {
  organizationId: string;
  search: CarrierListSearch;
  view: CarrierView;
  onViewChange: (view: CarrierView) => void;
  /** Absent for a role that cannot add carriers. */
  onAdd?: () => void;
  onClearFilters: () => void;
};

/** The carrier directory in its card: the tabs and ordering, then the rows. */
export function CarriersTable({
  organizationId,
  search,
  view,
  onViewChange,
  onAdd,
  onClearFilters,
}: CarriersTableProps) {
  const query = useQuery(carriersQueries.list(organizationId, search));
  const navigate = useNavigate();

  const columns = useMemo(
    () => carriersColumns(organizationId),
    [organizationId]
  );

  const { density, table } = useDataTable({
    preferenceKey: "carriers",
    columns,
    data: query.data?.data ?? emptyCarriers,
    rowCount: query.data?.meta.total ?? 0,
  });

  const viewCounts = useQuery(
    carriersQueries.viewCounts(organizationId, search.search)
  );

  function orderBy(sortBy: CarrierSortField, sort: "asc" | "desc") {
    void navigate({
      search: (previous) => ({
        ...previous,
        page: 1,
        // A newly picked field starts in its natural direction.
        sort:
          sortBy === search.sortBy ? sort : carrierSortDefaultDirection(sortBy),
        sortBy,
      }),
      to: ".",
    });
  }

  const tabs = (
    <>
      <ListCardTabs
        items={carrierViews.map((item) => ({
          ...item,
          // The open tab's own total until every tab's count arrives.
          count:
            viewCounts.data?.[item.value] ??
            (item.value === view ? query.data?.meta.total : undefined),
        }))}
        label="Carrier views"
        onValueChange={onViewChange}
        value={view}
      />
      <div className="ml-auto flex items-center">
        <TableDisplayMenu
          density={density}
          ordering={{
            direction: search.sort,
            directionLabel: carrierSortDirectionLabel,
            field: search.sortBy,
            fields: carrierSortFieldItems,
            hint: "Carriers with no on-time figure yet come last.",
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
      <ListCard aria-label="Carriers" header={tabs}>
        <div className="p-4">
          <DataTableError
            title="Unable to load carriers"
            description="Try loading the carrier directory again."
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
      aria-label="Carriers"
      footer={
        empty ? null : <DataTablePagination table={table} noun="carriers" />
      }
      header={tabs}
    >
      {empty ? (
        <CarriersEmptyState
          onAdd={onAdd}
          onClearFilters={onClearFilters}
          search={search}
        />
      ) : (
        <div className="@container/carriers min-w-0 overflow-x-auto md:overflow-x-clip">
          <DataTable
            table={table}
            // The name links to the page for keyboards; the row is a larger target.
            onRowClick={(carrier) => {
              void navigate({
                params: { carrierId: carrier.id },
                to: "/carriers/$carrierId",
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

type CarriersEmptyStateProps = {
  search: CarrierListSearch;
  onAdd?: () => void;
  onClearFilters: () => void;
};

function CarriersEmptyState({
  search,
  onAdd,
  onClearFilters,
}: CarriersEmptyStateProps) {
  if (search.search || search.status !== "all") {
    return (
      <EmptyState
        action={
          <Button onClick={onClearFilters} variant="outline">
            Show all carriers
          </Button>
        }
        description="Try another search or clear the filters."
        illustration="no-results"
        title="No matching carriers"
      />
    );
  }

  if (search.archived) {
    return (
      <EmptyState
        description="Carriers you archive keep their past loads and show here."
        illustration="no-requests"
        title="No archived carriers"
      />
    );
  }

  return (
    <EmptyState
      action={
        onAdd ? (
          <div className="grid justify-items-center gap-3">
            <Button onClick={onAdd}>Add your first carrier</Button>
            <p className="text-muted-foreground text-meta">
              You will need their MC or DOT number.
            </p>
          </div>
        ) : null
      }
      description="Add the carriers you hand loads to. You can then give a load to a carrier instead of one of your own drivers."
      illustration="no-requests"
      title="No carriers yet"
    />
  );
}
