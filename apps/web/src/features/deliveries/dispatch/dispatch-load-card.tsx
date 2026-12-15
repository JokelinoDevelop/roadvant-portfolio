import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, MessageSquare, X } from "lucide-react";

import { AppointmentWindowBar } from "@/components/app/appointment-window-bar";
import { Lane } from "@/components/app/lane";
import type { TimeState } from "@/components/app/time-state";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useNow } from "@/hooks/use-now";
import { formatMiles } from "@/lib/distance-format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { getInitials } from "@/utils/get-initials";

import { DeliveryCheckInPanel } from "../check-ins/delivery-check-in-panel";
import { deliveriesQueries } from "../deliveries.queries";
import type { DeliveryListItem } from "../deliveries.types";
import type { DeliveryListSearch } from "../shared/delivery-list-search";
import { deliveryTimeState } from "../shared/delivery-stage";
import { formatWindowDuration } from "../shared/delivery-window-state";
import type { DeliveryQuickAction } from "../table/deliveries-quick-actions";
import { QuickActionButtons } from "../table/deliveries-row-actions";
import { DispatchLoadAttention } from "./dispatch-load-attention";
import {
  driverName,
  driverReply,
  driverReplyLabels,
  nextStopWhen,
  placeLabel,
  upcomingStop,
} from "./dispatch-row";

const timingClasses: Record<TimeState, string> = {
  "on-time": "text-foreground",
  "at-risk": "text-warning-text",
  late: "text-destructive-text",
};

type DispatchLoadCardProps = {
  organizationId: string;
  row: DeliveryListItem;
  search: DeliveryListSearch;
  onOpen: () => void;
  onAction: (action: DeliveryQuickAction, row: DeliveryListItem) => void;
  onClose: () => void;
};

/**
 * The load selected on the map, at a glance: lane, why it needs attention,
 * how far it has to go, its next stop's window against now, the driver and
 * truck, and what can be done with it.
 */
export function DispatchLoadCard({
  organizationId,
  row,
  search,
  onOpen,
  onAction,
  onClose,
}: DispatchLoadCardProps) {
  const now = useNow(60_000);
  const stop = upcomingStop(row);

  // Prefetched on row hover and by the loader for a selection in the URL;
  // the driver's number and the check-in come from it.
  const { data: delivery } = useQuery(
    deliveriesQueries.detail(organizationId, row.id)
  );

  return (
    <article
      aria-label={`Load ${row.loadNumber}`}
      className="flex flex-col gap-3"
    >
      <CardHeader onClose={onClose} row={row} />
      <DispatchLoadAttention
        driverPhone={delivery?.currentRequest?.driverPhone ?? null}
        row={row}
      />
      {delivery ? (
        <DeliveryCheckInPanel
          delivery={delivery}
          organizationId={organizationId}
        />
      ) : null}
      {row.tracking ? (
        <TrackingFacts now={now} tracking={row.tracking} />
      ) : null}
      {stop ? <NextStopWindow now={now} row={row} stop={stop} /> : null}
      <Separator />
      <DriverAndRate row={row} />
      <CardActions
        onAction={onAction}
        onOpen={onOpen}
        row={row}
        search={search}
      />
    </article>
  );
}

type CardHeaderProps = {
  row: DeliveryListItem;
  onClose: () => void;
};

/** Load number, customer and lane, with the way to close the card. */
function CardHeader({ row, onClose }: CardHeaderProps) {
  return (
    <header className="flex items-start justify-between gap-3">
      <div className="grid min-w-0 gap-1">
        <p className="text-muted-foreground text-meta truncate">
          <span className="text-foreground/80 font-mono">{row.loadNumber}</span>{" "}
          {row.customer.name}
        </p>
        <Lane
          className="text-dialog-title"
          destination={placeLabel(row.destination) ?? "—"}
          layout="inline"
          origin={placeLabel(row.origin) ?? "—"}
        />
      </div>
      <Button
        aria-label="Close load card"
        onClick={onClose}
        size="icon-xs"
        variant="ghost"
      >
        <X aria-hidden="true" />
      </Button>
    </header>
  );
}

type NextStopWindowProps = {
  row: DeliveryListItem;
  stop: NonNullable<DeliveryListItem["nextStop"]>;
  now: number | null;
};

/** The next stop, when it is due, and its window against now. */
function NextStopWindow({ row, stop, now }: NextStopWindowProps) {
  const state = deliveryTimeState(row);

  return (
    <>
      <Separator />
      <div className="grid gap-2">
        <div className="text-control flex items-baseline justify-between gap-3">
          <span className="text-muted-foreground truncate">
            {stop.type === "pickup" ? "Pickup" : "Drop-off"} ·{" "}
            {stop.locationName ?? "Unnamed stop"}
          </span>
          <span className={cn("shrink-0 font-semibold", timingClasses[state])}>
            {capitalize(nextStopWhen(stop, now))}
          </span>
        </div>
        {stop.appointmentStart && stop.appointmentEnd ? (
          <AppointmentWindowBar
            expectedArrival={row.tracking?.eta?.at ?? null}
            now={now}
            state={state}
            timeZone={stop.timeZone}
            windowEnd={stop.appointmentEnd}
            windowStart={stop.appointmentStart}
          />
        ) : null}
      </div>
    </>
  );
}

type DriverAndRateProps = { row: DeliveryListItem };

function DriverAndRate({ row }: DriverAndRateProps) {
  const name = driverName(row);
  const reply = driverReply(row);

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className="bg-primary text-primary-foreground text-2xs inline-grid size-8 shrink-0 place-items-center rounded-full font-semibold"
        >
          {name ? getInitials(name) : "—"}
        </span>
        <div className="grid min-w-0 gap-0.5">
          <span className="truncate font-medium">
            {name ?? "No driver yet"}
          </span>
          {reply ? (
            <span
              className={cn(
                "text-meta truncate",
                reply === "expired"
                  ? "text-destructive-text"
                  : "text-muted-foreground"
              )}
            >
              {driverReplyLabels[reply]}
            </span>
          ) : (
            <Equipment row={row} />
          )}
        </div>
      </div>
      {row.rateCents === null ? null : (
        <div className="grid shrink-0 justify-items-end gap-0.5">
          <span className="text-muted-foreground text-meta">Rate</span>
          <span className="font-money font-semibold">
            {formatMoney(row.rateCents, "USD")}
          </span>
        </div>
      )}
    </div>
  );
}

type CardActionsProps = {
  row: DeliveryListItem;
  search: DeliveryListSearch;
  onOpen: () => void;
  onAction: (action: DeliveryQuickAction, row: DeliveryListItem) => void;
};

/** Open load, message the driver, and the row's quick actions. */
function CardActions({ row, search, onOpen, onAction }: CardActionsProps) {
  const closed = row.status === "completed" || row.status === "cancelled";
  const canMessage = driverName(row) !== null && !closed;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button className="min-w-36 flex-1" onClick={onOpen}>
          Open load
          <ArrowRight aria-hidden="true" />
        </Button>
        {canMessage ? (
          <Button
            nativeButton={false}
            render={
              <Link
                params={{ id: row.id }}
                search={{ ...search, chat: true }}
                to="/deliveries/$id"
              />
            }
            variant="outline"
          >
            <MessageSquare aria-hidden="true" />
            Message
          </Button>
        ) : null}
      </div>
      {/* The row's quick actions, as in the list's hover actions. */}
      <div className="flex flex-wrap gap-1.5 empty:hidden">
        <QuickActionButtons onAction={onAction} row={row} />
      </div>
    </>
  );
}

type EquipmentProps = { row: DeliveryListItem };

function Equipment({ row }: EquipmentProps) {
  const parts = [
    row.truckNumber ? `TRK ${row.truckNumber}` : null,
    row.trailerNumber ? `TRL ${row.trailerNumber}` : null,
  ].filter(Boolean);

  if (parts.length === 0) {
    return null;
  }

  return (
    <span className="text-muted-foreground text-meta truncate font-mono">
      {parts.join(" · ")}
    </span>
  );
}

type TrackingFactsProps = {
  tracking: NonNullable<DeliveryListItem["tracking"]>;
  now: number | null;
};

/** Distance left and the last update, the tracking facts the API reports. */
function TrackingFacts({ tracking, now }: TrackingFactsProps) {
  const lastAt = tracking.lastLocationAt
    ? Date.parse(tracking.lastLocationAt)
    : null;

  const distance =
    tracking.remainingDistanceMeters === null
      ? null
      : formatMiles(tracking.remainingDistanceMeters);

  let lastUpdate = "No location yet";

  if (lastAt !== null) {
    lastUpdate =
      now === null ? "—" : `${formatWindowDuration(now - lastAt, "floor")} ago`;
  }

  return (
    <dl className="text-control grid grid-cols-2 gap-3">
      <div className="grid gap-0.5">
        <dt className="text-muted-foreground text-meta">Distance left</dt>
        <dd>{distance ?? "—"}</dd>
      </div>
      <div className="grid gap-0.5">
        <dt className="text-muted-foreground text-meta">Last update</dt>
        <dd>{lastUpdate}</dd>
      </div>
    </dl>
  );
}

function capitalize(text: string | null) {
  return text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}` : null;
}
