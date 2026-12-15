import { useQueries, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useMemo } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { ListCard, ListCardTabs } from "@/components/app/list-card";
import { DataTable } from "@/components/table/data-table";
import { DataTableError } from "@/components/table/data-table-error";
import { DataTablePagination } from "@/components/table/data-table-pagination";
import { useDataTable } from "@/components/table/use-data-table";
import { deliveriesQueries } from "@/features/deliveries/deliveries.queries";
import type { DeliveryListItem } from "@/features/deliveries/deliveries.types";
import type { DeliveryListParams } from "@/features/deliveries/shared/delivery-list-search";
import { RelatedLoadsCard } from "@/features/deliveries/shared/related-loads-card";
import { relatedLoadsColumns } from "@/features/deliveries/shared/related-loads-columns";

import { customerLoadsViews } from "../shared/customer-detail-search";
import type { CustomerLoadsView } from "../shared/customer-detail-search";

const views = {
  all: {
    label: "All",
    empty: "Loads booked for this customer show up here.",
    status: "all",
    sort: undefined,
  },
  current: {
    label: "Now and next",
    empty: "Nothing under way or planned for this customer.",
    status: "ongoing",
    // The next appointment first.
    sort: "appointment_asc",
  },
  completed: {
    label: "Completed",
    empty: "No completed loads yet.",
    status: "completed",
    sort: "updated_desc",
  },
} as const satisfies Record<
  CustomerLoadsView,
  {
    label: string;
    empty: string;
    status: DeliveryListParams["status"];
    sort: DeliveryListParams["sort"];
  }
>;

/**
 * How many loads the overview previews before "See all": enough to reach
 * the foot of the facts beside them on a customer with a place or two.
 */
const RECENT_LOADS = 8;

const noLoads: DeliveryListItem[] = [];

/**
 * One page of the customer's loads in a view of the Loads tab. Shared with
 * the route loader so the page renders warm.
 */
export function customerLoadsParams(
  customerId: string,
  view: CustomerLoadsView,
  page: number,
  pageSize: number
): DeliveryListParams {
  const { status, sort } = views[view];

  return { customerId, page, pageSize, search: "", status, sort };
}

/** The customer's latest few loads in any status, for the overview. */
export function customerRecentLoadsParams(
  customerId: string
): DeliveryListParams {
  return customerLoadsParams(customerId, "all", 1, RECENT_LOADS);
}

/**
 * How many loads the customer has in a view. The total comes from the list
 * itself, asked for one row, so a tab's number matches the rows it opens.
 */
export function customerLoadsCount(
  organizationId: string,
  customerId: string,
  view: CustomerLoadsView
) {
  return {
    ...deliveriesQueries.list(
      organizationId,
      customerLoadsParams(customerId, view, 1, 1)
    ),
    select: (page: { meta: { total: number } }) => page.meta.total,
  };
}

type CustomerLoadsProps = {
  organizationId: string;
  customerId: string;
};

/**
 * The overview's taste of the customer's loads: the latest few, and the way
 * to all of them on the Loads tab.
 */
export function CustomerRecentLoads({
  organizationId,
  customerId,
}: CustomerLoadsProps) {
  const query = useQuery(
    deliveriesQueries.list(
      organizationId,
      customerRecentLoadsParams(customerId)
    )
  );

  const total = query.data?.meta.total ?? 0;

  return (
    <RelatedLoadsCard
      action={
        total > RECENT_LOADS ? (
          <Link
            className="text-primary-text text-control font-medium underline-offset-4 hover:underline"
            from="/customers/$customerId"
            search={(previous) => ({ ...previous, tab: "loads" })}
            to="."
          >
            See all {total}
          </Link>
        ) : null
      }
      emptyMessage={views.all.empty}
      query={query}
      showCustomer={false}
      title="Recent loads"
    />
  );
}

/**
 * Every load booked for the customer, as the page's Loads tab: all of them,
 * the open ones or the completed ones, each with how many it holds, paged
 * through the URL. The card fits the window and scrolls inside, so switching
 * between a long view and a short one moves nothing.
 */
export function CustomerLoads({
  organizationId,
  customerId,
}: CustomerLoadsProps) {
  const {
    loads: view,
    page,
    pageSize,
  } = useSearch({ from: "/_protected/customers/$customerId" });

  const navigate = useNavigate({ from: "/customers/$customerId" });

  const query = useQuery(
    deliveriesQueries.list(
      organizationId,
      customerLoadsParams(customerId, view, page, pageSize)
    )
  );

  const counts = useQueries({
    queries: customerLoadsViews.map((item) =>
      customerLoadsCount(organizationId, customerId, item)
    ),
  });

  const columns = useMemo(
    () => relatedLoadsColumns({ showCustomer: false }),
    []
  );

  const { table } = useDataTable({
    columns,
    data: query.data?.data ?? noLoads,
    rowCount: query.data?.meta.total ?? 0,
  });

  const empty = query.data?.data.length === 0;

  return (
    <ListCard
      aria-label="Loads"
      footer={
        query.isError || empty ? null : (
          <DataTablePagination noun="loads" table={table} />
        )
      }
      header={
        <ListCardTabs
          items={customerLoadsViews.map((item, index) => ({
            count:
              counts[index]?.data ??
              (item === view ? query.data?.meta.total : undefined),
            label: views[item].label,
            value: item,
          }))}
          label="Customer's loads"
          onValueChange={(next) => {
            void navigate({
              search: (previous) => ({ ...previous, loads: next, page: 1 }),
            });
          }}
          value={view}
        />
      }
    >
      {query.isError ? (
        <div className="p-4">
          <DataTableError
            description="Check your connection and try loading them again."
            error={query.error}
            onRetry={() => {
              void query.refetch();
            }}
            title="Couldn't load the loads"
          />
        </div>
      ) : null}
      {empty ? (
        <EmptyState
          compact
          illustration="no-requests"
          title={views[view].empty}
        />
      ) : null}
      {!query.isError && !empty ? (
        <div className="@container min-w-0 overflow-x-auto md:overflow-x-clip">
          <DataTable
            loading={query.isPending}
            stale={query.isPlaceholderData}
            stickyHeader
            table={table}
            tableClassName="min-w-0"
          />
        </div>
      ) : null}
    </ListCard>
  );
}
