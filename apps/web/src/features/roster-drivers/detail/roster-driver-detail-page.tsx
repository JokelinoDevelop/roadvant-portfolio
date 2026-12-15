import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, LayoutDashboard, Package } from "lucide-react";

import { listPageClasses } from "@/components/app/list-card";
import { LiveIndicator } from "@/components/app/live-indicator";
import { RecordHeader } from "@/components/app/record-header";
import { RecordNotFound } from "@/components/app/record-not-found";
import { TopBar } from "@/components/app/top-bar";
import { DataTableError } from "@/components/table/data-table-error";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsCount, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { isMissingRecordError } from "@/lib/missing-record";
import { cn } from "@/lib/utils";

import { rosterDriversQueries } from "../roster-drivers.queries";
import type { RosterDriver } from "../roster-drivers.types";
import { RosterDriverStatusChip } from "../shared/roster-driver-availability";
import type { RosterDriverDetailTab } from "../shared/roster-driver-detail-search";
import { RosterDriverDetailActions } from "./roster-driver-detail-actions";
import { RosterDriverInfo } from "./roster-driver-info";
import {
  RosterDriverLoads,
  rosterDriverLoadsCount,
  RosterDriverRecentLoads,
} from "./roster-driver-loads";
import { RosterDriverRightNow } from "./roster-driver-right-now";
import { RosterDriverStats } from "./roster-driver-stats";

type RosterDriverDetailPageProps = {
  organizationId: string;
  rosterDriverId: string;
};

export function RosterDriverDetailPage({
  organizationId,
  rosterDriverId,
}: RosterDriverDetailPageProps) {
  const { data, error, isError, isPending, refetch } = useQuery(
    rosterDriversQueries.detail(organizationId, rosterDriverId)
  );

  const notFound = isError && isMissingRecordError(error);
  const { tab } = useSearch({ from: "/_protected/drivers/$rosterDriverId" });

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
        parent={<Link to="/drivers">Drivers</Link>}
      />

      {isPending ? (
        <div className="grid gap-5 px-4 pt-5 md:px-6">
          <Skeleton className="h-56" />
          <Skeleton className="h-48" />
        </div>
      ) : null}

      {notFound ? <RosterDriverNotFound /> : null}

      {isError && !notFound ? (
        <div className="p-6">
          <DataTableError
            description="Check your connection and try loading this driver again."
            error={error}
            onRetry={() => {
              void refetch();
            }}
            title="Couldn't load driver"
          />
        </div>
      ) : null}

      {data ? (
        <RosterDriverDocument driver={data} organizationId={organizationId} />
      ) : null}
    </div>
  );
}

/** A driver id that is malformed, or not in this organization. */
export function RosterDriverNotFound() {
  return (
    <RecordNotFound
      action={
        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          to="/drivers"
        >
          <ArrowLeft />
          Back to drivers
        </Link>
      }
      description="This driver isn't available in this organization."
      title="Driver not found"
    />
  );
}

type RosterDriverDocumentProps = {
  organizationId: string;
  driver: RosterDriver;
};

function RosterDriverDocument({
  organizationId,
  driver,
}: RosterDriverDocumentProps) {
  const timeZone = useOrganizationTimeZone();
  const { tab } = useSearch({ from: "/_protected/drivers/$rosterDriverId" });
  const navigate = useNavigate({ from: "/drivers/$rosterDriverId" });
  const { lastLocationAt } = driver.availability;
  const archived = driver.archivedAt !== null;
  const onLoads = tab === "loads";

  const { data: loadCount } = useQuery(
    rosterDriverLoadsCount(organizationId, driver.id, "all")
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
          <RosterDriverDetailActions
            driver={driver}
            organizationId={organizationId}
          />
        }
        meta={
          <>
            <RosterDriverStatusChip
              archived={archived}
              availability={driver.availability}
            />
            {!archived &&
            driver.availability.status === "on_load" &&
            lastLocationAt ? (
              <LiveIndicator timeZone={timeZone} updatedAt={lastLocationAt} />
            ) : null}
          </>
        }
        name={driver.name}
        tabs={
          <Tabs
            onValueChange={(next: RosterDriverDetailTab) => {
              void navigate({
                // The header stays where it is; only what is under it changes.
                resetScroll: false,
                search: (previous) => ({ ...previous, tab: next }),
              });
            }}
            value={tab}
          >
            <TabsList aria-label="Driver's page" variant="page">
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
      {archived ? (
        <p className="text-muted-foreground shrink-0 text-sm">
          Archived: can&apos;t be given new loads. Loads they already run keep
          them.
        </p>
      ) : null}
      {onLoads ? (
        <RosterDriverLoads
          organizationId={organizationId}
          rosterDriverId={driver.id}
        />
      ) : (
        <>
          <RosterDriverStats
            organizationId={organizationId}
            rosterDriverId={driver.id}
          />
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21.5rem] xl:grid-cols-[minmax(0,1fr)_22.5rem]">
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
              <RosterDriverRightNow
                driver={driver}
                organizationId={organizationId}
              />
              <RosterDriverRecentLoads
                organizationId={organizationId}
                rosterDriverId={driver.id}
              />
            </div>
            <RosterDriverInfo driver={driver} organizationId={organizationId} />
          </div>
        </>
      )}
    </div>
  );
}
