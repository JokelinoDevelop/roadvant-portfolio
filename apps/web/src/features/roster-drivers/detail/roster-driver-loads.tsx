import { useQueries, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useMemo } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { ListCard, ListCardTabs } from "@/components/app/list-card";
import { DataTable } from "@/components/table/data-table";
import { DataTableError } from "@/components/table/data-table-error";
import { DataTablePagination } from "@/components/table/data-table-pagination";
import { DEFAULT_PAGE_SIZE } from "@/components/table/page-size-options";
import { useDataTable } from "@/components/table/use-data-table";
import { deliveriesQueries } from "@/features/deliveries/deliveries.queries";
import type { DeliveryListItem } from "@/features/deliveries/deliveries.types";
import type { DeliveryListParams } from "@/features/deliveries/shared/delivery-list-search";
import { RelatedLoadsCard } from "@/features/deliveries/shared/related-loads-card";
import { relatedLoadsColumns } from "@/features/deliveries/shared/related-loads-columns";

import { rosterDriverLoadsViews } from "../shared/roster-driver-detail-search";
import type { RosterDriverLoadsView } from "../shared/roster-driver-detail-search";

const views = {
  all: {
    label: "All",
    empty: "Loads given to this driver show up here.",
    status: "all",
    sort: undefined,
  },
  current: {
    label: "Now and next",
    empty: "Nothing planned for this driver.",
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
  RosterDriverLoadsView,
  {
    label: string;
    empty: string;
    status: DeliveryListParams["status"];
    sort: DeliveryListParams["sort"];
  }
>;

/** How many loads the overview previews before "See all". */
const RECENT_LOADS = 5;

const noLoads: DeliveryListItem[] = [];

/**
 * One page of the driver's loads in a view of the Loads tab. Shared with
 * the route loader so the page renders warm.
 */
export function rosterDriverLoadsParams(
  rosterDriverId: string,
  view: RosterDriverLoadsView,
  page: number,
  pageSize: number
): DeliveryListParams {
  const { status, sort } = views[view];

  return { rosterDriverId, page, pageSize, search: "", status, sort };
}

/**
 * The driver's open loads by next appointment: what "Right now" reads the
 * running load from, whatever else the page is showing.
 */
export function rosterDriverOpenLoadsParams(
  rosterDriverId: string
): DeliveryListParams {
  return rosterDriverLoadsParams(
    rosterDriverId,
    "current",
    1,
    DEFAULT_PAGE_SIZE
  );
}

/** The driver's latest few loads in any status, for the overview. */
export function rosterDriverRecentLoadsParams(
  rosterDriverId: string
): DeliveryListParams {
  return rosterDriverLoadsParams(rosterDriverId, "all", 1, RECENT_LOADS);
}

/**
 * How many loads the driver has in a view. The total comes from the list
 * itself, asked for one row, so a tab's number matches the rows it opens.
 */
export function rosterDriverLoadsCount(
  organizationId: string,
  rosterDriverId: string,
  view: RosterDriverLoadsView
) {
  return {
    ...deliveriesQueries.list(
      organizationId,
      rosterDriverLoadsParams(rosterDriverId, view, 1, 1)
    ),
    select: (data: { meta: { total: number } }) => data.meta.total,
  };
}

type RosterDriverLoadsProps = {
  organizationId: string;
  rosterDriverId: string;
};

/**
 * The overview's taste of the driver's loads: the latest few, and the way
 * to all of them on the Loads tab.
 */
export function RosterDriverRecentLoads({
  organizationId,
  rosterDriverId,
}: RosterDriverLoadsProps) {
  const query = useQuery(
    deliveriesQueries.list(
      organizationId,
      rosterDriverRecentLoadsParams(rosterDriverId)
    )
  );

  const total = query.data?.meta.total ?? 0;

  return (
    <RelatedLoadsCard
      action={
        total > RECENT_LOADS ? (
          <Link
            className="text-primary-text text-control font-medium underline-offset-4 hover:underline"
            from="/drivers/$rosterDriverId"
            search={(previous) => ({ ...previous, tab: "loads" })}
            to="."
          >
            See all {total}
          </Link>
        ) : null
      }
      emptyMessage={views.all.empty}
      query={query}
      showCustomer
      title="Recent loads"
    />
  );
}

/**
 * Every load the driver was given, as the page's Loads tab: all of them,
 * the open ones or the completed ones, each with how many it holds, paged
 * through the URL. The card fits the window and scrolls inside, so
 * switching between a long view and a short one moves nothing.
 */
export function RosterDriverLoads({
  organizationId,
  rosterDriverId,
}: RosterDriverLoadsProps) {
  const {
    loads: view,
    page,
    pageSize,
  } = useSearch({ from: "/_protected/drivers/$rosterDriverId" });

  const navigate = useNavigate({ from: "/drivers/$rosterDriverId" });

  const query = useQuery(
    deliveriesQueries.list(
      organizationId,
      rosterDriverLoadsParams(rosterDriverId, view, page, pageSize)
    )
  );

  const counts = useQueries({
    queries: rosterDriverLoadsViews.map((item) =>
      rosterDriverLoadsCount(organizationId, rosterDriverId, item)
    ),
  });

  const columns = useMemo(
    () => relatedLoadsColumns({ showCustomer: true }),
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
          items={rosterDriverLoadsViews.map((item, index) => ({
            count:
              counts[index]?.data ??
              (item === view ? query.data?.meta.total : undefined),
            label: views[item].label,
            value: item,
          }))}
          label="Driver's loads"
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
