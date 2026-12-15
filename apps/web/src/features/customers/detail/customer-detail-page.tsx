import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, LayoutDashboard, Package } from "lucide-react";

import { listPageClasses } from "@/components/app/list-card";
import { RecordHeader } from "@/components/app/record-header";
import { RecordNotFound } from "@/components/app/record-not-found";
import { StatusChip } from "@/components/app/status-badge";
import { TopBar } from "@/components/app/top-bar";
import { DataTableError } from "@/components/table/data-table-error";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsCount, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AnalyticsDateRange } from "@/features/analytics/analytics.types";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { isMissingRecordError } from "@/lib/missing-record";
import { cn } from "@/lib/utils";

import { customersQueries } from "../customers.queries";
import type { Customer } from "../customers.types";
import { CustomerLocationsCard } from "../locations/customer-locations-card";
import type { CustomerDetailTab } from "../shared/customer-detail-search";
import { resolveCustomerPerformanceRange } from "../shared/customer-performance-period";
import { CustomerDetailActions } from "./customer-detail-actions";
import { CustomerFacts } from "./customer-facts";
import {
  CustomerLoads,
  customerLoadsCount,
  CustomerRecentLoads,
} from "./customer-loads";
import { CustomerPerformance } from "./customer-performance";

type CustomerDetailPageProps = {
  organizationId: string;
  customerId: string;
  /**
   * The performance period's dates the route loader fetched; undefined when
   * the loader could not resolve them.
   */
  loadedPerformanceRange: AnalyticsDateRange | null | undefined;
};

export function CustomerDetailPage({
  organizationId,
  customerId,
  loadedPerformanceRange,
}: CustomerDetailPageProps) {
  const { period, tab } = useSearch({
    from: "/_protected/customers/$customerId",
  });

  const timeZone = useOrganizationTimeZone();

  // The loader's dates win, so server and browser never read different days.
  const performanceRange =
    loadedPerformanceRange === undefined
      ? resolveCustomerPerformanceRange(period, timeZone, new Date())
      : loadedPerformanceRange;

  const { data, error, isError, isPending, refetch } = useQuery(
    customersQueries.detail(organizationId, customerId)
  );

  const notFound = isError && isMissingRecordError(error);

  return (
    // The Loads tab fits the window like a list page; the overview scrolls.
    <div
      className={
        tab === "loads"
          ? listPageClasses.page
          : "bg-muted flex min-h-full flex-col"
      }
    >
      <TopBar
        current={data?.name}
        parent={<Link to="/customers">Customers</Link>}
      />

      {isPending ? (
        <div className="grid gap-5 px-4 pt-5 md:px-6">
          <Skeleton className="h-56" />
          <Skeleton className="h-48" />
        </div>
      ) : null}

      {notFound ? <CustomerNotFound /> : null}

      {isError && !notFound ? (
        <div className="p-6">
          <DataTableError
            description="Check your connection and try loading this customer again."
            error={error}
            onRetry={() => {
              void refetch();
            }}
            title="Couldn't load customer"
          />
        </div>
      ) : null}

      {data ? (
        <CustomerDocument
          customer={data}
          organizationId={organizationId}
          performanceRange={performanceRange}
        />
      ) : null}
    </div>
  );
}

/** A customer id that is malformed, or not in this organization. */
export function CustomerNotFound() {
  return (
    <RecordNotFound
      action={
        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          to="/customers"
        >
          <ArrowLeft />
          Back to customers
        </Link>
      }
      description="This customer isn't available in this organization."
      title="Customer not found"
    />
  );
}

type CustomerDocumentProps = {
  organizationId: string;
  customer: Customer;
  performanceRange: AnalyticsDateRange | null;
};

function CustomerDocument({
  organizationId,
  customer,
  performanceRange,
}: CustomerDocumentProps) {
  const { tab } = useSearch({ from: "/_protected/customers/$customerId" });
  const navigate = useNavigate({ from: "/customers/$customerId" });
  const onLoads = tab === "loads";

  const { data: loadCount } = useQuery(
    customerLoadsCount(organizationId, customer.id, "all")
  );

  return (
    <div
      className={cn(
        "flex flex-col gap-5 px-4 pt-5 pb-10 md:px-6",
        // The Loads tab is exactly the window: its table scrolls inside.
        onLoads && "min-h-0 flex-1 lg:pb-5"
      )}
    >
      <RecordHeader
        actions={
          <CustomerDetailActions
            customer={customer}
            organizationId={organizationId}
          />
        }
        meta={
          customer.archivedAt ? (
            <StatusChip tone="off">Archived</StatusChip>
          ) : (
            <StatusChip tone="on-time">Active</StatusChip>
          )
        }
        name={customer.name}
        tabs={
          <Tabs
            onValueChange={(next: CustomerDetailTab) => {
              void navigate({
                // The header stays where it is; only what is under it changes.
                resetScroll: false,
                search: (previous) => ({ ...previous, tab: next }),
              });
            }}
            value={tab}
          >
            <TabsList aria-label="Customer's page" variant="page">
              <TabsTrigger value="overview">
                <LayoutDashboard aria-hidden="true" />
                Overview
              </TabsTrigger>
              <TabsTrigger value="loads">
                <Package aria-hidden="true" />
                Loads
                {loadCount === undefined ? null : (
                  <TabsCount>{loadCount}</TabsCount>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />
      {customer.archivedAt ? (
        <p className="text-muted-foreground shrink-0 text-sm">
          Archived: can&apos;t be chosen for new loads. Existing loads keep this
          customer.
        </p>
      ) : null}
      {onLoads ? (
        <CustomerLoads
          customerId={customer.id}
          organizationId={organizationId}
        />
      ) : (
        <>
          <CustomerPerformance
            customerId={customer.id}
            organizationId={organizationId}
            range={performanceRange}
          />
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21.5rem] xl:grid-cols-[minmax(0,1fr)_22.5rem]">
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
              <CustomerLocationsCard
                customer={customer}
                organizationId={organizationId}
              />
              <CustomerRecentLoads
                customerId={customer.id}
                organizationId={organizationId}
              />
            </div>
            <CustomerFacts
              customer={customer}
              organizationId={organizationId}
            />
          </div>
        </>
      )}
    </div>
  );
}
