import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";

import {
  JourneyTimeline,
  TimelineEvent,
} from "@/components/app/journey-timeline";
import { ListCard } from "@/components/app/list-card";
import { formatMiles } from "@/lib/distance-format";

import type { DeliveryDetail } from "../../deliveries.types";
import { describeMissingRequirements } from "../../proof/proof-labels";
import type { DeliveryProofStop } from "../../proof/proof-labels";
import { proofQueries } from "../../proof/proof.queries";
import type { StopEditors } from "../../stops/stop-editors";
import { formatCompactDuration, routeMeters } from "../load-format";
import type { NextStep, NumberedStop } from "../next-step/next-step";
import { LoadStop } from "./load-stop";
import { buildLoadStops } from "./load-stops";
import type { LoadStopRow } from "./load-stops";

type LoadStopsCardProps = {
  delivery: DeliveryDetail;
  organizationId: string;
  ordered: NumberedStop[];
  step: NextStep;
  /** The current year, so a window in it reads without one. */
  year: number;
  editors: StopEditors;
};

/**
 * The load's stops in plan order, in a card that scrolls inside the window:
 * each stop with its appointment, address and what was recorded there, and
 * the drive between them. What happened on the load is on the History tab.
 */
export function LoadStopsCard({
  delivery,
  organizationId,
  ordered,
  step,
  year,
  editors,
}: LoadStopsCardProps) {
  const { data: proof } = useQuery({
    ...proofQueries.delivery(organizationId, delivery.id),
    enabled: delivery.status !== "draft",
  });

  const rows = buildLoadStops(delivery, ordered, step);

  return (
    <ListCard
      aria-label="Stops"
      header={
        <>
          <h2 className="py-3.5 text-base font-semibold">Stops</h2>
          <span className="text-muted-foreground text-meta min-w-0">
            {routeSummary(delivery, ordered)}
          </span>
          {editors.canManage ? (
            <button
              className="text-primary-text text-control focus-visible:ring-ring/40 ml-auto inline-flex shrink-0 items-center gap-1 rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5"
              disabled={!editors.canAddStop}
              onClick={() => editors.addStop()}
              type="button"
            >
              <Plus aria-hidden="true" />
              Add stop
            </button>
          ) : null}
        </>
      }
    >
      {ordered.length === 0 ? (
        <p className="text-muted-foreground px-5 py-6 text-sm">No stops yet.</p>
      ) : (
        <JourneyTimeline aria-label="Stops" className="px-5 py-5">
          {rows.map((row, index) =>
            row.kind === "stop" ? (
              <StopRow
                delivery={delivery}
                editors={editors}
                key={row.key}
                last={index === rows.length - 1}
                organizationId={organizationId}
                proofStop={proof?.stops.find(
                  ({ stopId }) => stopId === row.stop.stop.id
                )}
                row={row}
                step={step}
                year={year}
              />
            ) : (
              <LegRow delivery={delivery} key={row.key} row={row} />
            )
          )}
        </JourneyTimeline>
      )}
    </ListCard>
  );
}

type StopRowProps = {
  delivery: DeliveryDetail;
  organizationId: string;
  row: Extract<LoadStopRow, { kind: "stop" }>;
  last: boolean;
  step: NextStep;
  year: number;
  editors: StopEditors;
  /** The stop's proof of delivery, once loaded. */
  proofStop: DeliveryProofStop | undefined;
};

function StopRow({
  delivery,
  organizationId,
  row,
  last,
  step,
  year,
  editors,
  proofStop,
}: StopRowProps) {
  const { stop, number } = row.stop;
  const missing = proofStop?.missingRequirements ?? [];

  return (
    <LoadStop
      delivery={delivery}
      editors={editors}
      hasProof={
        proofStop
          ? proofStop.proof !== null || proofStop.files.length > 0
          : false
      }
      isFirst={number === 1}
      isLast={last}
      numbered={row.stop}
      organizationId={organizationId}
      proofGap={
        stop.departedAt && missing.length > 0
          ? describeMissingRequirements(missing)
          : null
      }
      signedBy={proofStop?.proof?.receiverName ?? null}
      state={row.state}
      step={step}
      travelled={row.travelled}
      year={year}
    />
  );
}

type LegRowProps = {
  delivery: DeliveryDetail;
  row: Extract<LoadStopRow, { kind: "leg" }>;
};

/** The drive to the next stop: its length, and what is left while under way. */
function LegRow({ delivery, row }: LegRowProps) {
  const legMeters = row.to.stop.legDistanceMeters;
  const miles = legMeters === null ? null : formatMiles(legMeters);

  if (row.progress === "current") {
    const left = [
      delivery.remainingDistanceMeters === null
        ? miles
        : `${formatMiles(delivery.remainingDistanceMeters)} left`,
      delivery.remainingDurationSeconds === null
        ? null
        : `about ${formatCompactDuration(delivery.remainingDurationSeconds * 1000)} of driving`,
    ].filter(Boolean);

    return (
      <TimelineEvent
        detail={left.length > 0 ? left.join(" · ") : undefined}
        title={row.late ? "On the way, behind schedule" : "On the way"}
        tone={row.late ? "late" : "done"}
        travelled
      />
    );
  }

  // Without a routed distance there is nothing to say about the drive.
  if (miles === null) {
    return null;
  }

  return (
    <TimelineEvent
      quiet
      title={miles}
      tone={row.progress === "done" ? "done" : "planned"}
      travelled={row.progress === "done"}
    />
  );
}

/** "458 mi · 8h 19m drive", as far as the route is known. */
function routeSummary(delivery: DeliveryDetail, ordered: NumberedStop[]) {
  const meters = routeMeters(delivery.stops);

  if (ordered.length === 0) {
    return null;
  }

  // The stops are counted by the list itself; this is the drive.
  return [
    meters === null ? null : formatMiles(meters),
    delivery.drivingDurationSeconds === null
      ? null
      : `${formatCompactDuration(delivery.drivingDurationSeconds * 1000)} drive`,
  ]
    .filter(Boolean)
    .join(" · ");
}
