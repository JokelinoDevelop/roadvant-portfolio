import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  MessageCircleQuestion,
  MessageSquare,
  Plus,
} from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Lane } from "@/components/app/lane";
import { OrganizationDate } from "@/components/app/organization-time";
import { ProgressTrack } from "@/components/app/progress-track";
import type { TimeState } from "@/components/app/time-state";
import { Button } from "@/components/ui/button";
import { DeliveryUpdates } from "@/features/notifications/delivery-updates";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { useNow } from "@/hooks/use-now";
import { formatTimeInZone } from "@/lib/date-formatting";
import { cn } from "@/lib/utils";
import { getInitials } from "@/utils/get-initials";

import { checkInConfirmation } from "../check-ins/check-in-confirmation";
import { useRequestCheckIn } from "../check-ins/request-check-in.mutation";
import type { DeliveryListItem } from "../deliveries.types";
import { UnreadMessagesBadge } from "../messages/unread-messages-badge";
import { AttentionReasonChip } from "../shared/attention-reason-chip";
import type { AttentionReason } from "../shared/attention-reasons";
import { boardDayLabel, localDay } from "../shared/board-days";
import type { DeliveryListSearch } from "../shared/delivery-list-search";
import { deliveryTimeState } from "../shared/delivery-stage";
import { deliveredOutcome } from "../shared/load-outcome";
import {
  loadStatus,
  loadStatusLabels,
  loadStatusStage,
} from "../shared/load-status";
import type { DeliveryQuickAction } from "../table/deliveries-quick-actions";
import { quickActionIcon } from "../table/deliveries-row-actions";
import { DispatchDriverPopover } from "./dispatch-driver-popover";
import {
  driverName,
  driverReply,
  driverReplyLabels,
  nextStopTiming,
  placeLabel,
  upcomingStop,
} from "./dispatch-row";
import { closeOutNeeds, rowAction } from "./dispatch-row-action";

const timingClasses: Record<TimeState, string> = {
  "on-time": "text-foreground",
  "at-risk": "text-warning-text",
  late: "text-destructive-text",
};

type DispatchLoadCellProps = {
  row: DeliveryListItem;
  search: DeliveryListSearch;
  organizationId: string;
};

/** The load number, linking to the load; the customer under it. */
export function DispatchLoadCell({
  row,
  search,
  organizationId,
}: DispatchLoadCellProps) {
  return (
    <div className="grid min-w-0 gap-0.5">
      <div className="flex min-w-0 items-center gap-x-1.5">
        <Link
          className="hover:text-primary-text truncate font-mono font-medium underline-offset-4 transition-colors hover:underline focus-visible:underline"
          params={{ id: row.id }}
          search={search}
          to="/deliveries/$id"
        >
          {row.loadNumber}
        </Link>
        <UnreadMessagesBadge
          deliveryId={row.id}
          organizationId={organizationId}
          search={search}
        />
        <DeliveryUpdates
          deliveryId={row.id}
          loadNumber={row.loadNumber}
          organizationId={organizationId}
        />
      </div>
      <span
        className="text-muted-foreground text-meta truncate"
        title={row.customer.name}
      >
        {row.customer.name}
      </span>
    </div>
  );
}

type DispatchRowCellProps = { row: DeliveryListItem };

/** Where the load goes: its first stop's town over its last. */
export function DispatchLaneCell({ row }: DispatchRowCellProps) {
  const origin = placeLabel(row.origin);
  const destination = placeLabel(row.destination);

  if (!origin && !destination) {
    return <span className="text-subtle-foreground">No stops yet</span>;
  }

  return <Lane destination={destination ?? "—"} origin={origin ?? "—"} />;
}

/**
 * Where the load stands: the five-step track with the status under it, in
 * the words the load's own page uses. A cancelled load has no track.
 */
export function DispatchProgressCell({ row }: DispatchRowCellProps) {
  const status = loadStatus(row);
  const stage = loadStatusStage(status);

  if (stage === null) {
    return (
      <span className="text-muted-foreground">{loadStatusLabels[status]}</span>
    );
  }

  return (
    <ProgressTrack
      label={loadStatusLabels[status]}
      showLabel
      stage={stage}
      state={deliveryTimeState(row)}
    />
  );
}

/** How a closed load ended: on time, how late, or cancelled. */
export function DispatchOutcomeCell({ row }: DispatchRowCellProps) {
  if (row.status !== "completed") {
    return (
      <span className="text-muted-foreground">
        {loadStatusLabels[loadStatus(row)]}
      </span>
    );
  }

  const { label, late } = deliveredOutcome(row.finalStop);

  return (
    <span className={cn("truncate", late && "text-destructive-text")}>
      {label}
    </span>
  );
}

/**
 * What a delivered load still needs before it can be invoiced, with how the
 * delivery itself went under it.
 */
export function DispatchCloseOutCell({ row }: DispatchRowCellProps) {
  const needs = closeOutNeeds(row);

  return (
    <div className="grid min-w-0 gap-0.5">
      <span className="truncate font-medium" title={needs ?? undefined}>
        {needs ?? "Nothing left to do"}
      </span>
      <span className="text-muted-foreground text-meta truncate">
        {deliveredOutcome(row.finalStop).label}
      </span>
    </div>
  );
}

/**
 * Reasons the row already says in other words: the timing reads "late",
 * the status and the driver cell say nobody has the load, and the driver
 * cell says a request expired.
 */
const SAID_ELSEWHERE = new Set<AttentionReason["kind"]>([
  "late",
  "no_driver",
  "request_expired",
]);

/**
 * When the next stop is due, coloured by time state, with the one thing
 * that most needs attention beside it and where the stop is below. A load
 * set aside says until when instead.
 */
export function DispatchNextStopCell({ row }: DispatchRowCellProps) {
  const now = useNow(60_000);
  const stop = upcomingStop(row);

  const reason = row.attentionReasons.find(
    ({ kind }) => !SAID_ELSEWHERE.has(kind)
  );

  let chip = reason ? (
    <span className="flex max-w-full shrink-0 items-center">
      <AttentionReasonChip delivery={row} reason={reason} />
    </span>
  ) : null;

  if (row.attentionSnoozedUntil) {
    chip = <SnoozedChip until={row.attentionSnoozedUntil} />;
  }

  if (!stop) {
    return chip ?? <span className="text-subtle-foreground">No stops yet</span>;
  }

  return (
    <div className="grid min-w-0 gap-0.5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span
          className={cn(
            "font-medium whitespace-normal",
            timingClasses[deliveryTimeState(row)]
          )}
        >
          {nextStopTiming(stop, now)}
        </span>
        {chip}
      </div>
      {stop.locationName ? (
        <span
          className="text-muted-foreground text-meta truncate"
          title={stop.locationName}
        >
          {stop.locationName}
        </span>
      ) : null}
    </div>
  );
}

type SnoozedChipProps = { until: string };

/**
 * "Snoozed until 3:00 PM" today, else the day it comes back ("tomorrow",
 * "Sat, Dec 5"), on the organization's clock.
 */
function SnoozedChip({ until }: SnoozedChipProps) {
  const timeZone = useOrganizationTimeZone();
  const now = useNow(60_000);
  const day = localDay(Date.parse(until), timeZone);
  const dayLabel = boardDayLabel(day, now, timeZone);

  let when = dayLabel;

  if (dayLabel === "Today") {
    when = formatTimeInZone(until, timeZone);
  } else if (dayLabel === "Tomorrow") {
    when = "tomorrow";
  }

  return (
    <span className="bg-muted text-muted-foreground inline-flex max-w-full items-center rounded-md px-2 text-xs leading-4.5 font-medium whitespace-normal">
      Snoozed until {when}
    </span>
  );
}

/** When a closed load last changed, on the organization's calendar. */
export function DispatchUpdatedCell({ row }: DispatchRowCellProps) {
  return <OrganizationDate value={row.updatedAt} />;
}

type DispatchDriverCellProps = {
  row: DeliveryListItem;
  organizationId: string;
};

/**
 * Who drives, with their truck number or the answer their request waits
 * for. The cell opens the driver's card, where the load is given to someone
 * else, its equipment corrected or the driver taken off it. A load nobody
 * has opens the same card on who can take it: the organization's drivers
 * to pick from, or for a carrier's load the request to its driver.
 */
export function DispatchDriverCell({
  row,
  organizationId,
}: DispatchDriverCellProps) {
  const hasDriver = driverName(row) !== null;
  const canAssign = row.allowedActions.includes("send_request");

  if (!(hasDriver || canAssign)) {
    return <DriverSummary row={row} />;
  }

  return (
    <DispatchDriverPopover organizationId={organizationId} row={row}>
      <DriverSummary assignLabel="Assign driver" row={row} />
    </DispatchDriverPopover>
  );
}

type DriverSummaryProps = {
  row: DeliveryListItem;
  /** What the empty cell offers while it is a button; absent, it only says nobody drives. */
  assignLabel?: string;
};

function DriverSummary({ row, assignLabel }: DriverSummaryProps) {
  const name = driverName(row);

  if (!name) {
    return (
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className="border-input-strong text-muted-foreground inline-grid size-[26px] shrink-0 place-items-center rounded-full border border-dashed @max-5xl/loads:hidden"
        >
          <Plus className="size-3" />
        </span>
        <span
          className={cn(
            "truncate",
            assignLabel ? "font-medium" : "text-muted-foreground"
          )}
        >
          {assignLabel ?? "No driver yet"}
        </span>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden="true"
        className="bg-accent text-muted-foreground text-2xs inline-grid size-[26px] shrink-0 place-items-center rounded-full font-semibold @max-5xl/loads:hidden"
      >
        {getInitials(name)}
      </span>
      <div className="grid min-w-0 gap-0.5">
        <span className="truncate font-medium" title={name}>
          {name}
        </span>
        <DriverDetail row={row} />
      </div>
    </div>
  );
}

type DispatchNextActionCellProps = {
  row: DeliveryListItem;
  organizationId: string;
  search: DeliveryListSearch;
  onAction: (action: DeliveryQuickAction, row: DeliveryListItem) => void;
};

/**
 * The one thing the load is waiting for from the office, as a button: a
 * driver to assign, a question for the driver, a chat to answer, a stop
 * time to record for a truck that does not report its own, or paperwork to
 * finish.
 */
export function DispatchNextActionCell({
  row,
  organizationId,
  search,
  onAction,
}: DispatchNextActionCellProps) {
  const now = useNow(60_000);
  const next = rowAction(row, now);

  if (!next) {
    return null;
  }

  if (next.kind === "check_in") {
    return <RequestCheckInButton organizationId={organizationId} row={row} />;
  }

  if (next.kind === "quick") {
    return (
      <Button
        onClick={() => onAction(next.action, row)}
        size="xs"
        variant="outline"
      >
        {quickActionIcon(next.action)}
        {next.label}
      </Button>
    );
  }

  return (
    <Button
      nativeButton={false}
      render={
        <Link
          params={{ id: row.id }}
          search={
            next.kind === "chat"
              ? { ...search, chat: true }
              : { ...search, tab: next.tab }
          }
          to="/deliveries/$id"
        />
      }
      size="xs"
      variant="outline"
    >
      {next.kind === "chat" ? (
        <MessageSquare aria-hidden="true" />
      ) : (
        <ArrowRight aria-hidden="true" />
      )}
      {next.kind === "chat" ? "Open chat" : next.label}
    </Button>
  );
}

type RequestCheckInButtonProps = {
  row: DeliveryListItem;
  organizationId: string;
};

/** Asks the driver how the load is going, from the row. */
function RequestCheckInButton({
  row,
  organizationId,
}: RequestCheckInButtonProps) {
  const requestCheckIn = useRequestCheckIn(organizationId, row.id);
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <Button
        disabled={requestCheckIn.isPending}
        onClick={() => setConfirming(true)}
        size="xs"
        variant="outline"
      >
        <MessageCircleQuestion aria-hidden="true" />
        Request check-in
      </Button>
      <ConfirmDialog
        confirmLabel="Ask the driver"
        description={checkInConfirmation(row.loadNumber)}
        onConfirm={() => requestCheckIn.mutate()}
        onOpenChange={setConfirming}
        open={confirming}
        title="Request a check-in?"
      />
    </>
  );
}

type DriverDetailProps = { row: DeliveryListItem };

/** The reply a request waits for, else the truck number. */
function DriverDetail({ row }: DriverDetailProps) {
  const reply = driverReply(row);

  if (reply) {
    return (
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
    );
  }

  if (!row.truckNumber) {
    return null;
  }

  return (
    <span className="text-muted-foreground text-meta truncate">
      TRK <span className="font-mono">{row.truckNumber}</span>
    </span>
  );
}
