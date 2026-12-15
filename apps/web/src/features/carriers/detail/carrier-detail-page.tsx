import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { RecordHeader } from "@/components/app/record-header";
import { RecordNotFound } from "@/components/app/record-not-found";
import { TopBar } from "@/components/app/top-bar";
import { DataTableError } from "@/components/table/data-table-error";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isMissingRecordError } from "@/lib/missing-record";

import { carriersQueries } from "../carriers.queries";
import type { Carrier } from "../carriers.types";
import { CarrierDriversCard } from "../drivers/carrier-drivers-card";
import { CarrierStatusChip } from "../shared/carrier-status-chip";
import { CarrierDetailActions } from "./carrier-detail-actions";
import { CarrierFacts } from "./carrier-facts";
import { CarrierPerformance } from "./carrier-performance";
import { CarrierRecentLoads } from "./carrier-recent-loads";

type CarrierDetailPageProps = {
  organizationId: string;
  carrierId: string;
};

export function CarrierDetailPage({
  organizationId,
  carrierId,
}: CarrierDetailPageProps) {
  const { data, error, isError, isPending, refetch } = useQuery(
    carriersQueries.detail(organizationId, carrierId)
  );

  const notFound = isError && isMissingRecordError(error);

  return (
    <div className="bg-muted flex min-h-full flex-col">
      <TopBar
        current={data?.name}
        parent={<Link to="/carriers">Carriers</Link>}
      />

      {isPending ? (
        <div className="grid gap-5 px-4 pt-5 md:px-6">
          <Skeleton className="h-56" />
          <Skeleton className="h-48" />
        </div>
      ) : null}

      {notFound ? <CarrierNotFound /> : null}

      {isError && !notFound ? (
        <div className="p-6">
          <DataTableError
            description="Check your connection and try loading this carrier again."
            error={error}
            onRetry={() => {
              void refetch();
            }}
            title="Couldn't load carrier"
          />
        </div>
      ) : null}

      {data ? (
        <CarrierDocument carrier={data} organizationId={organizationId} />
      ) : null}
    </div>
  );
}

/** A carrier id that is malformed, or not in this organization. */
export function CarrierNotFound() {
  return (
    <RecordNotFound
      action={
        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          to="/carriers"
        >
          <ArrowLeft />
          Back to carriers
        </Link>
      }
      description="This carrier isn't available in this organization."
      title="Carrier not found"
    />
  );
}

type CarrierDocumentProps = {
  organizationId: string;
  carrier: Carrier;
};

function CarrierDocument({ organizationId, carrier }: CarrierDocumentProps) {
  return (
    <div className="flex flex-col gap-5 px-4 pt-5 pb-10 md:px-6">
      <RecordHeader
        actions={
          <CarrierDetailActions
            carrier={carrier}
            organizationId={organizationId}
          />
        }
        meta={<CarrierStatusChip carrier={carrier} />}
        name={carrier.name}
        stats={
          <CarrierPerformance
            carrierId={carrier.id}
            organizationId={organizationId}
          />
        }
        // The person to call; the numbers are in the panel beside the page.
        subtitle={[carrier.contactName, carrier.contactPhone]
          .filter(Boolean)
          .join(" · ")}
      />
      {carrier.status === "blocked" || carrier.archivedAt ? (
        <p className="text-muted-foreground text-sm">
          Can&apos;t be assigned to new loads. Existing loads keep this carrier.
        </p>
      ) : null}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21.5rem] xl:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
          <CarrierDriversCard
            carrier={carrier}
            organizationId={organizationId}
          />
          <CarrierRecentLoads
            carrierId={carrier.id}
            organizationId={organizationId}
          />
        </div>
        <CarrierFacts carrier={carrier} organizationId={organizationId} />
      </div>
    </div>
  );
}
