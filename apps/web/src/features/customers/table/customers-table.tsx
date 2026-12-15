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

import { customersQueries } from "../customers.queries";
import type { CustomerListItem } from "../customers.types";
import {
  customerSortDefaultDirection,
  customerSortDirectionLabel,
  customerSortFieldItems,
  toCustomerListQuery,
} from "../shared/customer-list-search";
import type {
  CustomerListSearch,
  CustomerSortField,
  CustomerView,
} from "../shared/customer-list-search";
import { customersColumns } from "./customers-columns";

const emptyCustomers: CustomerListItem[] = [];

const customerViews: { value: CustomerView; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "noTeam", label: "No team" },
  { value: "archived", label: "Archived" },
];

type CustomersTableProps = {
  organizationId: string;
  search: CustomerListSearch;
  view: CustomerView;
  onViewChange: (view: CustomerView) => void;
  /**
   * Offers the "No team" tab: for owners and managers of an organization
   * that uses teams, who place the customers team-only members cannot see.
   */
  showNoTeamView: boolean;
  /** Absent for a role that cannot add customers. */
  onAdd?: () => void;
  onClearSearch: () => void;
};

/** The customer directory in its card: the tabs and ordering, then the rows. */
export function CustomersTable({
  organizationId,
  search,
  view,
  onViewChange,
  showNoTeamView,
  onAdd,
  onClearSearch,
}: CustomersTableProps) {
  const query = useQuery(
    customersQueries.list(organizationId, toCustomerListQuery(search))
  );

  const navigate = useNavigate();

  const columns = useMemo(
    () => customersColumns(organizationId),
    [organizationId]
  );

  const { density, table } = useDataTable({
    preferenceKey: "customers",
    columns,
    data: query.data?.data ?? emptyCustomers,
    rowCount: query.data?.meta.total ?? 0,
  });

  const viewCounts = useQuery(
    customersQueries.viewCounts(organizationId, search.search)
  );

  function orderBy(sortBy: CustomerSortField, sort: "asc" | "desc") {
    void navigate({
      search: (previous) => ({
        ...previous,
        page: 1,
        // A newly picked field starts in its natural direction.
        sort:
          sortBy === search.sortBy
            ? sort
            : customerSortDefaultDirection(sortBy),
        sortBy,
      }),
      to: ".",
    });
  }

  const tabs = (
    <>
      <ListCardTabs
        items={customerViews
          // An open "No team" tab stays, so the page never shows no tab chosen.
          .filter(
            (item) =>
              item.value !== "noTeam" || showNoTeamView || view === "noTeam"
          )
          .map((item) => ({
            ...item,
            // The open tab's own total until every tab's count arrives.
            count:
              viewCounts.data?.[item.value] ??
              (item.value === view ? query.data?.meta.total : undefined),
          }))}
        label="Customer views"
        onValueChange={onViewChange}
        value={view}
      />
      <div className="ml-auto flex items-center">
        <TableDisplayMenu
          density={density}
          ordering={{
            direction: search.sort,
            directionLabel: customerSortDirectionLabel,
            field: search.sortBy,
            fields: customerSortFieldItems,
            hint: "Customers with no loads or no on-time figure yet come last.",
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
      <ListCard aria-label="Customers" header={tabs}>
        <div className="p-4">
          <DataTableError
            title="Unable to load customers"
            description="Try loading the customer directory again."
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
      aria-label="Customers"
      footer={
        empty ? null : <DataTablePagination table={table} noun="customers" />
      }
      header={tabs}
    >
      {empty ? (
        <CustomersEmptyState
          onAdd={onAdd}
          onClearSearch={onClearSearch}
          search={search}
        />
      ) : (
        <div className="@container/customers min-w-0 overflow-x-auto md:overflow-x-clip">
          <DataTable
            table={table}
            // The name links to the page for keyboards; the row is a larger target.
            onRowClick={(customer) => {
              void navigate({
                params: { customerId: customer.id },
                to: "/customers/$customerId",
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

type CustomersEmptyStateProps = {
  search: CustomerListSearch;
  onAdd?: () => void;
  onClearSearch: () => void;
};

function CustomersEmptyState({
  search,
  onAdd,
  onClearSearch,
}: CustomersEmptyStateProps) {
  if (search.search) {
    return (
      <EmptyState
        action={
          <Button onClick={onClearSearch} variant="outline">
            Clear search
          </Button>
        }
        description="Try another name or clear your search."
        illustration="no-results"
        title="No matching customers"
      />
    );
  }

  if (search.withoutTeam) {
    return (
      <EmptyState
        description="Members who see only their teams' customers can see all of them."
        illustration="all-on-track"
        title="Every customer is on a team"
      />
    );
  }

  if (search.status === "archived") {
    return (
      <EmptyState
        description="Customers you archive keep their past loads and show here."
        illustration="no-requests"
        title="No archived customers"
      />
    );
  }

  return (
    <EmptyState
      action={
        onAdd ? <Button onClick={onAdd}>Add your first customer</Button> : null
      }
      description="Add the businesses you haul for. You can then book loads for them and share tracking with their teams."
      illustration="no-requests"
      title="No customers yet"
    />
  );
}
