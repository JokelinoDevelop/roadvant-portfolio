import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { FileText, History, LayoutDashboard, Receipt } from "lucide-react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/app/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsCount, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { notificationsQueries } from "@/features/notifications/notifications.queries";

import { accessorialsQueries } from "../accessorials/accessorials.queries";
import type { DeliveryDetail } from "../deliveries.types";
import { documentsQueries } from "../documents/documents.queries";
import { DeliveryMessagesButton } from "../messages/delivery-messages-button";
import type { DelayNotice } from "../notify-customer/delay-notice";
import type { DeliveryDetailTab } from "../shared/delivery-detail-search";
import type { StopEditors } from "../stops/stop-editors";
import type { LoadDialogs } from "./load-actions/load-dialogs";
import { LoadMoreMenu } from "./load-actions/load-more-menu";
import { laneEnds } from "./load-format";
import { LoadPrimaryAction } from "./load-primary-action";
import { LoadStanding } from "./load-standing";
import { loadStatusBadge } from "./load-status";
import type { NextStep, NumberedStop } from "./next-step/next-step";

type LoadHeaderProps = {
  delivery: DeliveryDetail;
  organizationId: string;
  ordered: NumberedStop[];
  step: NextStep;
  /** Null until the browser's clock is read; the status waits for it. */
  now: number | null;
  tab: DeliveryDetailTab;
  dialogs: LoadDialogs;
  stopEditors: StopEditors;
  canCreateDeliveries: boolean;
  canShareTracking: boolean;
  delayNotice: DelayNotice | null;
  lifecycleBlocked: boolean;
  isFetching: boolean;
  needsFreshDetail: boolean;
};

/**
 * The load's header: the lane as its name with the status beside it, the
 * load number and customer under it, the driver's chat, everything else
 * under More, the next thing to do as the main button, one line on where
 * the load stands (a band when it needs the office), and the page's tabs.
 */
export function LoadHeader({
  delivery,
  organizationId,
  ordered,
  step,
  now,
  tab,
  dialogs,
  stopEditors,
  canCreateDeliveries,
  canShareTracking,
  delayNotice,
  lifecycleBlocked,
  isFetching,
  needsFreshDetail,
}: LoadHeaderProps) {
  const navigate = useNavigate({ from: "/deliveries/$id" });
  const lane = laneEnds(ordered);

  const badge = now === null ? null : loadStatusBadge(delivery, step);

  const { data: documents } = useQuery(
    documentsQueries.delivery(organizationId, delivery.id)
  );

  // Drafts never had a driver, so they have no charges to review.
  const { data: toReview = 0 } = useQuery({
    ...accessorialsQueries.delivery(organizationId, delivery.id),
    enabled: delivery.status !== "draft",
    select: (charges) =>
      charges.accessorials.filter(({ status }) => status === "pending").length,
  });

  // The signed-in user's unread updates about this load, read on Activity.
  const { data: updates = 0 } = useQuery({
    ...notificationsQueries.unreadByDelivery(organizationId),
    select: (loads) =>
      loads.find((item) => item.deliveryId === delivery.id)?.count ?? 0,
  });

  const name = lane.destination
    ? `${lane.origin} → ${lane.destination}`
    : lane.origin;

  return (
    // Never squeezed by a page that fits the window: the columns give way.
    <section className="bg-card text-card-foreground shadow-card shrink-0 overflow-hidden rounded-2xl border">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3 px-4 pt-4 pb-3 sm:px-6 sm:pt-5">
        <div className="grid min-w-0 flex-[1_1_min(30rem,100%)] gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-2xl leading-tight font-semibold tracking-tight wrap-break-word">
              {name}
            </h1>
            {now === null ? (
              <Skeleton aria-label="Loading the status" className="h-5 w-20" />
            ) : null}
            {badge ? (
              <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
            ) : null}
          </div>
          <p className="text-muted-foreground text-control flex min-w-0 flex-wrap items-center gap-x-1.5">
            <LoadNumber value={delivery.loadNumber} />
            <span aria-hidden="true">·</span>
            <Link
              className="hover:text-foreground hover:underline"
              params={{ customerId: delivery.customer.id }}
              to="/customers/$customerId"
            >
              {delivery.customer.name}
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          {delivery.currentRequest ? (
            <DeliveryMessagesButton
              deliveryId={delivery.id}
              label="Message driver"
              organizationId={organizationId}
            />
          ) : null}
          <LoadMoreMenu
            canCreateDeliveries={canCreateDeliveries}
            canShareTracking={canShareTracking}
            delivery={delivery}
            dialogs={dialogs}
            isFetching={isFetching}
            needsFreshDetail={needsFreshDetail}
            delayNotice={delayNotice}
          />
          <LoadPrimaryAction
            delivery={delivery}
            dialogs={dialogs}
            lifecycleBlocked={lifecycleBlocked}
            step={step}
            stopEditors={stopEditors}
          />
        </div>
      </div>
      <div className="px-4 pb-4 sm:px-6">
        <LoadStanding
          canShareTracking={canShareTracking}
          delayNotice={delayNotice}
          delivery={delivery}
          dialogs={dialogs}
          now={now}
          step={step}
        />
      </div>
      <div className="border-t px-3">
        <Tabs
          onValueChange={(next: DeliveryDetailTab) => {
            void navigate({
              // The header stays where it is; only what is under it changes.
              resetScroll: false,
              search: (previous) => ({
                ...previous,
                activityPage: 1,
                replayAt: undefined,
                tab: next,
                trackingSession: undefined,
              }),
            });
          }}
          value={tab}
        >
          <TabsList aria-label="Load's page" variant="page">
            <TabsTrigger value="overview">
              <LayoutDashboard aria-hidden="true" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="documents">
              <FileText aria-hidden="true" />
              Documents
              {documents && documents.length > 0 ? (
                <TabsCount>{documents.length}</TabsCount>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="charges">
              <Receipt aria-hidden="true" />
              Charges
              {toReview > 0 ? (
                <TabsCount>{toReview} to review</TabsCount>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="history">
              <History aria-hidden="true" />
              Activity
              {updates > 0 ? <TabsCount>{updates} new</TabsCount> : null}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
    </section>
  );
}

/** The load number, copied on a click: people paste it into emails and calls. */
function LoadNumber({ value }: { value: string }) {
  return (
    <button
      aria-label="Copy load number"
      className="hover:text-foreground focus-visible:ring-ring/40 cursor-copy rounded-sm font-mono text-xs outline-none focus-visible:ring-2"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          toast.success("Copied load number");
        } catch {
          toast.error("Couldn't copy the load number");
        }
      }}
      title="Copy load number"
      type="button"
    >
      {value}
    </button>
  );
}
