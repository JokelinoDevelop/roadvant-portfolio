import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { StopNote, TimelineStop } from "@/components/app/journey-timeline";
import { StatusBadge } from "@/components/app/status-badge";
import type { StatusTone } from "@/components/app/status-badge";
import type { StopNodeState } from "@/components/app/stop-node";
import { cn } from "@/lib/utils";

import type { DeliveryDetail, DeliveryStop } from "../../deliveries.types";
import { formatCompactStopAppointmentWindow } from "../../shared/delivery-appointment-format";
import { appointmentTiming } from "../../shared/delivery-window-state";
import type { StopEditors } from "../../stops/stop-editors";
import { formatStopAddress } from "../../stops/stop-format";
import { StopMoreMenu } from "../../stops/stop-more-menu";
import { StopWarningsNotice } from "../../stops/warnings/stop-warnings-notice";
import {
  formatCompactDuration,
  stopClock,
  stopKind,
  stopTitle,
} from "../load-format";
import type { NextStep, NumberedStop } from "../next-step/next-step";

type LoadStopProps = {
  delivery: DeliveryDetail;
  organizationId: string;
  numbered: NumberedStop;
  state: StopNodeState;
  travelled: boolean;
  isFirst: boolean;
  isLast: boolean;
  step: NextStep;
  /** The current year, so a window in it reads without one. */
  year: number;
  editors: StopEditors;
  /** "Missing BOL photo" from the stop's proof; null when nothing is missing. */
  proofGap: string | null;
  /** Who signed for the stop, from its proof; null without one. */
  signedBy: string | null;
  /** The driver left proof for this stop, shown on the Documents tab. */
  hasProof: boolean;
};

/**
 * A stop on the load. One the truck has left is two lines: its appointment
 * and what was recorded there. The stop the truck is heading to, or is at,
 * also shows its address and instructions; a later one keeps them folded
 * under its place. Everything that changes the stop is behind its "More".
 */
export function LoadStop({
  delivery,
  organizationId,
  numbered,
  state,
  travelled,
  isFirst,
  isLast,
  step,
  year,
  editors,
  proofGap,
  signedBy,
  hasProof,
}: LoadStopProps) {
  const { stop, number } = numbered;
  const name = stopTitle(stop, number);
  const ahead = stop.departedAt === null;
  const address = ahead ? formatStopAddress(stop).lines.join(", ") : "";
  const times = stopTimesLine(stop, step, signedBy);
  // The line under the late stop says it is late, and by how much.
  const behind = step.kind === "late" && step.next.stop.id === stop.id;
  const chip = behind && times ? null : stopChip(stop, state, step);
  const foldable = state === "upcoming";

  return (
    <TimelineStop
      action={
        <StopMoreMenu
          editors={editors}
          hasProof={hasProof}
          isFirst={isFirst}
          isLast={isLast}
          number={number}
          replayAt={stop.arrivedAt}
          stop={stop}
        />
      }
      aria-label={`Stop ${number}: ${name}`}
      id={`delivery-stop-${stop.id}`}
      last={isLast}
      number={number}
      state={state}
      subtitle={`${stopKind(stop)} · ${formatCompactStopAppointmentWindow(stop, year)}`}
      title={
        <>
          {name}
          {chip ? (
            <StatusBadge tone={chip.tone}>{chip.label}</StatusBadge>
          ) : null}
          {proofGap ? (
            <StatusBadge tone="at-risk">{proofGap}</StatusBadge>
          ) : null}
        </>
      }
      travelled={travelled}
    >
      {times ? (
        <p
          className={cn(
            "text-control",
            behind && "text-destructive-text font-medium"
          )}
        >
          {times}
        </p>
      ) : null}
      <StopWarningsNotice
        canManage={editors.canManage}
        deliveryId={delivery.id}
        organizationId={organizationId}
        stop={stop}
      />
      {ahead ? (
        <StopDetails address={address} foldable={foldable} stop={stop} />
      ) : null}
    </TimelineStop>
  );
}

type StopDetailsProps = {
  stop: DeliveryStop;
  address: string;
  /** A later stop keeps these under its place until asked. */
  foldable: boolean;
};

/** The address and the driver's instructions of a stop still ahead. */
function StopDetails({ stop, address, foldable }: StopDetailsProps) {
  const [unfolded, setUnfolded] = useState(false);
  const detailsId = `delivery-stop-details-${stop.id}`;

  if (!(address || stop.instructions)) {
    return null;
  }

  return (
    <>
      {foldable ? (
        <button
          aria-controls={detailsId}
          aria-expanded={unfolded}
          className="text-muted-foreground text-meta hover:text-foreground focus-visible:ring-ring/40 inline-flex items-center gap-1 justify-self-start rounded-sm outline-none focus-visible:ring-2"
          onClick={() => setUnfolded((shown) => !shown)}
          type="button"
        >
          {stopPlace(stop) ?? "Address and instructions"}
          <ChevronDown aria-hidden="true" className="size-3.5" />
        </button>
      ) : null}
      {!foldable || unfolded ? (
        <div
          className={cn(
            "grid grid-cols-1 gap-3",
            // Only what the dispatcher unfolds arrives; the rest is the page.
            foldable && "motion-safe:animate-rise-in"
          )}
          id={detailsId}
        >
          {address ? (
            <p className="text-muted-foreground text-meta flex min-w-0 items-center gap-1">
              <span className="min-w-0 wrap-break-word">{address}</span>
              <CopyButton label="address" value={address} />
            </p>
          ) : null}
          {stop.instructions ? <StopNote>{stop.instructions}</StopNote> : null}
        </div>
      ) : null}
    </>
  );
}

/** "Joliet, Illinois": where a folded stop is, in a few words. */
function stopPlace(stop: DeliveryStop) {
  return [stop.city, stop.region].filter(Boolean).join(", ") || null;
}

/**
 * What was recorded at a stop, or how far behind the late next stop is, as
 * one sentence: "Arrived 8:48 PM, left 9:48 PM, 1h on site".
 */
export function stopTimesLine(
  stop: DeliveryStop,
  step: NextStep,
  signedBy: string | null
) {
  if (stop.arrivedAt && stop.departedAt) {
    const onSite = formatCompactDuration(
      Date.parse(stop.departedAt) - Date.parse(stop.arrivedAt)
    );

    return `Arrived ${stopClock(stop.arrivedAt, stop)}, left ${stopClock(stop.departedAt, stop)}, ${onSite} on site${signedBy ? ` · signed by ${signedBy}` : ""}`;
  }

  if (stop.arrivedAt) {
    return `Arrived ${stopClock(stop.arrivedAt, stop)}`;
  }

  if (
    step.kind === "late" &&
    step.next.stop.id === stop.id &&
    stop.appointmentEnd
  ) {
    const expected = step.etaAt
      ? `, now expected ${stopClock(step.etaAt, stop)}`
      : "";

    return `Window closed ${stopClock(stop.appointmentEnd, stop)}${expected}, ${formatCompactDuration(step.lateByMs)} behind`;
  }

  return null;
}

function stopChip(
  stop: DeliveryStop,
  state: StopNodeState,
  step: NextStep
): { tone: StatusTone; label: string } | null {
  if (stop.arrivedAt && stop.departedAt) {
    const timing = appointmentTiming(stop, Date.parse(stop.arrivedAt));

    return {
      tone: "neutral",
      label:
        timing?.tone === "late" ? `Done · ${timing.label}` : "Done · on time",
    };
  }

  if (stop.arrivedAt) {
    return { tone: "accent", label: "On site" };
  }

  if (state === "late") {
    return step.kind === "needs_driver"
      ? { tone: "late", label: "Late, needs a driver" }
      : { tone: "late", label: "Late" };
  }

  if (state === "at-risk") {
    return step.kind === "needs_driver"
      ? { tone: "at-risk", label: "Needs a driver" }
      : { tone: "at-risk", label: "At risk" };
  }

  return state === "next" ? { tone: "accent", label: "Next" } : null;
}
