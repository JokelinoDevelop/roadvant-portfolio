import type { UseQueryResult } from "@tanstack/react-query";
import { useMemo } from "react";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { DataTable } from "@/components/table/data-table";
import { DataTableError } from "@/components/table/data-table-error";
import { DataTablePagination } from "@/components/table/data-table-pagination";
import { useDataTable } from "@/components/table/use-data-table";

import type { DeliveryListItem, DeliveryListPage } from "../deliveries.types";
import { relatedLoadsColumns } from "./related-loads-columns";

const emptyDeliveries: DeliveryListItem[] = [];

type RelatedLoadsCardProps = {
  title: string;
  /** On the title's right, e.g. "See all 19". */
  action?: ReactNode;
  /** The page of loads, from the deliveries list query. */
  query: UseQueryResult<DeliveryListPage>;
  showCustomer: boolean;
  /** One line where the table would be, when there are none. */
  emptyMessage: string;
  /** Pages through the URL's `page` and `pageSize`. */
  paged?: boolean;
};

/** A white card of a driver's, customer's or carrier's loads. */
export function RelatedLoadsCard({
  title,
  action,
  query,
  showCustomer,
  emptyMessage,
  paged = false,
}: RelatedLoadsCardProps) {
  const columns = useMemo(
    () => relatedLoadsColumns({ showCustomer }),
    [showCustomer]
  );

  const { table } = useDataTable({
    columns,
    data: query.data?.data ?? emptyDeliveries,
    rowCount: query.data?.meta.total ?? 0,
  });

  const empty = query.data?.data.length === 0;

  return (
    <section
      aria-label={title}
      className="bg-card text-card-foreground shadow-card @container min-w-0 overflow-hidden rounded-xl border"
    >
      <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-4">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {query.isError ? (
        <div className="px-5 pb-5">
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
        <EmptyState compact illustration="no-requests" title={emptyMessage} />
      ) : null}
      {!query.isError && !empty ? (
        <DataTable
          loading={query.isPending}
          stale={query.isPlaceholderData}
          table={table}
          tableClassName="min-w-0"
        />
      ) : null}
      {paged && !query.isError && !empty ? (
        <div className="border-t px-5">
          <DataTablePagination noun="loads" table={table} />
        </div>
      ) : null}
    </section>
  );
}
