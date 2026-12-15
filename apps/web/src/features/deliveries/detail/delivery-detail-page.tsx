import { useQuery } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";

import { TopBar } from "@/components/app/top-bar";
import { DataTableError } from "@/components/table/data-table-error";
import { Skeleton } from "@/components/ui/skeleton";
import { useNow } from "@/hooks/use-now";
import { isMissingRecordError } from "@/lib/missing-record";
import { cn } from "@/lib/utils";

import { DeliveryChargesCard } from "../accessorials/delivery-charges-card";
import { DeliveryStopChargesCard } from "../accessorials/delivery-stop-charges-card";
import { DeliveryActivityCard } from "../activity/delivery-activity-card";
import { deliveriesQueries } from "../deliveries.queries";
import type { DeliveryDetail } from "../deliveries.types";
import { DeliveryDocumentsCard } from "../documents/delivery-documents-card";
import { RequestedDriverAssignment } from "../driver-request/requested-driver-assignment";
import { useLifecycleBlocked } from "../lifecycle/use-lifecycle-blocked";
import { DeliveryChatPanel } from "../messages/delivery-chat-panel";
import type { DelayNotice } from "../notify-customer/delay-notice";
import { DeliveryProofCard } from "../proof/delivery-proof-card";
import type { DeliveryDetailTab } from "../shared/delivery-detail-search";
import { StopEditorDialogs, useStopEditors } from "../stops/stop-editors";
import { sortAndNumberStopsByPosition } from "../stops/stop-format";
import { TripRecordCard } from "../tracking/trip-record-card";
import { DeliveryNotFound } from "./delivery-not-found";
import { LoadDialogsView, useLoadDialogs } from "./load-actions/load-dialogs";
import { stopTitle } from "./load-format";
import { LoadHeader } from "./load-header";
import { nextStepFor } from "./next-step/next-step";
import type { NextStep } from "./next-step/next-step";
import { LoadOverview } from "./overview/load-overview";

type DeliveryDetailPageProps = {
  id: string;
  organizationId: string;
  /** Whether the role may change deliveries in any status: documents, duplicating. */
  canCreateDeliveries: boolean;
  canManageDocuments: boolean;
  /** Sharing tracking links and telling the customer change the delivery. */
  canShareTracking: boolean;
};

export function DeliveryDetailPage({
  id,
  organizationId,
  canCreateDeliveries,
  canManageDocuments,
  canShareTracking,
}: DeliveryDetailPageProps) {
  const search = useSearch({ from: "/_protected/deliveries/$id" });

  const { data, error, isError, isFetching, isPending, refetch } = useQuery(
    deliveriesQueries.detail(organizationId, id)
  );

  const notFound = isError && isMissingRecordError(error);

  return (
    // The overview is exactly the window on a wide screen, like a list page:
    // its columns scroll, not the page. A window too short for three useful
    // columns lets the page scroll again, as the other tabs always do.
    <div
      className={cn(
        "bg-muted flex min-h-full flex-col",
        search.tab === "overview" && "lg:h-full lg:min-h-[44rem]"
      )}
    >
      <TopBar
        current={data?.loadNumber}
        parent={
          // Back to the list with the filters and view it was opened from.
          <Link
            search={{
              carrierId: search.carrierId,
              customerId: search.customerId,
              day: search.day,
              layout: search.layout,
              page: search.page,
              pageSize: search.pageSize,
              peek: search.peek,
              rosterDriverId: search.rosterDriverId,
              search: search.search,
              sort: search.sort,
              status: search.status,
            }}
            to="/deliveries"
          >
            Dispatch board
          </Link>
        }
      />

      {isPending ? <DetailSkeleton /> : null}

      {notFound ? <DeliveryNotFound /> : null}

      {isError && !notFound ? (
        <div className="p-6">
          <DataTableError
            description="Check your connection and try loading this load again."
            error={error}
            onRetry={() => {
              void refetch();
            }}
            title="Couldn't load this load"
          />
        </div>
      ) : null}

      {data ? (
        <LoadDocument
          canCreateDeliveries={canCreateDeliveries}
          canManageDocuments={canManageDocuments}
          canShareTracking={canShareTracking}
          delivery={data}
          isFetching={isFetching}
          key={`${organizationId}:${data.id}`}
          needsFreshDetail={isError}
          organizationId={organizationId}
          tab={search.tab}
        />
      ) : null}
    </div>
  );
}

type LoadDocumentProps = {
  delivery: DeliveryDetail;
  canCreateDeliveries: boolean;
  canManageDocuments: boolean;
  canShareTracking: boolean;
  organizationId: string;
  isFetching: boolean;
  needsFreshDetail: boolean;
  tab: DeliveryDetailTab;
};

/**
 * The load under its header: the open tab, with the chat floating over its
 * right edge on wide screens. Every dialog lives here once, so the header,
 * the stops and the facts panel open the same ones.
 */
function LoadDocument({
  delivery,
  canCreateDeliveries,
  canManageDocuments,
  canShareTracking,
  organizationId,
  isFetching,
  needsFreshDetail,
  tab,
}: LoadDocumentProps) {
  const now = useNow(60_000);
  const dialogs = useLoadDialogs();
  const stopEditors = useStopEditors(delivery);
  const ordered = sortAndNumberStopsByPosition(delivery.stops);
  // The server cannot read the browser's clock. Until it is read the page
  // lays out for the moment the load last changed, which gives the same
  // stops and buttons; only what depends on the time (the status and its
  // sentence) waits for the real clock.
  const step = nextStepFor(delivery, now ?? Date.parse(delivery.updatedAt));
  const overview = tab === "overview";

  const lifecycleBlocked = useLifecycleBlocked(
    delivery,
    isFetching,
    needsFreshDetail
  );

  return (
    <div
      className={cn(
        "grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)]",
        overview && "min-h-0 lg:grid-rows-[minmax(0,1fr)]"
      )}
    >
      <div
        className={cn(
          "flex min-w-0 flex-col gap-5 px-4 pt-5 pb-10 md:px-6",
          overview && "min-h-0 lg:pb-5"
        )}
      >
        <LoadHeader
          canCreateDeliveries={canCreateDeliveries}
          canShareTracking={canShareTracking}
          delivery={delivery}
          dialogs={dialogs}
          isFetching={isFetching}
          lifecycleBlocked={lifecycleBlocked}
          needsFreshDetail={needsFreshDetail}
          delayNotice={delayNoticeFor(delivery, step)}
          now={now}
          ordered={ordered}
          organizationId={organizationId}
          step={step}
          stopEditors={stopEditors}
          tab={tab}
        />
        {needsFreshDetail ? (
          <p className="text-destructive-text shrink-0 text-sm" role="alert">
            Refresh this load before taking an action.
          </p>
        ) : null}
        {overview ? (
          <LoadOverview
            canShareTracking={canShareTracking}
            delivery={delivery}
            dialogs={dialogs}
            ordered={ordered}
            organizationId={organizationId}
            step={step}
            stopEditors={stopEditors}
            year={new Date(now ?? delivery.updatedAt).getFullYear()}
          />
        ) : null}
        {tab === "documents" ? (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-2">
            <DeliveryDocumentsCard
              canManage={canManageDocuments}
              deliveryId={delivery.id}
              organizationId={organizationId}
            />
            <DeliveryProofCard
              delivery={delivery}
              organizationId={organizationId}
            />
          </div>
        ) : null}
        {tab === "charges" ? (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
            <DeliveryChargesCard
              delivery={delivery}
              organizationId={organizationId}
            />
            <DeliveryStopChargesCard
              delivery={delivery}
              organizationId={organizationId}
            />
          </div>
        ) : null}
        {tab === "history" ? (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
            <DeliveryActivityCard
              id={delivery.id}
              loadNumber={delivery.loadNumber}
              organizationId={organizationId}
              stops={delivery.stops}
            />
            <TripRecordCard
              delivery={delivery}
              organizationId={organizationId}
            />
          </div>
        ) : null}
      </div>
      <RequestedDriverAssignment delivery={delivery} />
      <DeliveryChatPanel delivery={delivery} organizationId={organizationId} />
      <LoadDialogsView
        canCreateDeliveries={canCreateDeliveries}
        delivery={delivery}
        dialogs={dialogs}
        isFetching={isFetching}
        needsFreshDetail={needsFreshDetail}
        organizationId={organizationId}
      />
      <StopEditorDialogs editors={stopEditors} />
    </div>
  );
}

/** The stop a delay notice would be about, while an active load runs late. */
function delayNoticeFor(
  delivery: DeliveryDetail,
  step: NextStep
): DelayNotice | null {
  if (delivery.status !== "active" || step.kind !== "late") {
    return null;
  }

  return {
    etaAt: step.etaAt,
    place: stopTitle(step.next.stop, step.next.number),
    stop: step.next.stop,
  };
}

function DetailSkeleton() {
  return (
    <div
      aria-label="Loading the load"
      className="grid w-full gap-5 px-4 pt-5 md:px-6"
    >
      <Skeleton className="h-40" />
      <Skeleton className="h-96" />
    </div>
  );
}
