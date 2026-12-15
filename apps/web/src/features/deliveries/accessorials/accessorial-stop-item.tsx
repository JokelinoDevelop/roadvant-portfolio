import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Map as MapIcon, Play, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

import { ArrivalAreaMap } from "@/components/form/arrival-area/arrival-area-fields";
import type { MapPosition } from "@/components/map/arrival-area-geojson";

import { formatStopClock } from "../stops/stop-clock";
import { trackingQueries } from "../tracking/tracking.queries";
import { formatMinutes } from "./accessorial-format";
import { AccessorialRow } from "./accessorial-row";
import type { Accessorial, AccessorialStop } from "./accessorials.queries";
import type { AccessorialDecision } from "./decide-accessorial.mutation";

const evidenceLink =
  "text-primary-text focus-visible:ring-ring/40 inline-flex items-center gap-1.5 rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2";

type AccessorialStopItemProps = {
  /** "Pickup · Acme Warehouse": the item's heading. */
  name: string;
  stop: AccessorialStop;
  /** What the customer is charged for this stop. */
  receivables: Accessorial[];
  /** What the broker owes the carrier for this stop. */
  payables: Accessorial[];
  deliveryId: string;
  organizationId: string;
  pendingIds: Set<string>;
  onDecide: (accessorialId: string, decision: AccessorialDecision) => void;
};

/**
 * One stop's wait against its free time, the evidence behind it, and its
 * charges: billed to the customer, and owed to the carrier where passed on.
 */
export function AccessorialStopItem({
  name,
  stop,
  receivables,
  payables,
  deliveryId,
  organizationId,
  pendingIds,
  onDecide,
}: AccessorialStopItemProps) {
  const clock = (value: string) => formatStopClock(value, stop);
  const disagrees = stop.presence?.disagreesWithRecorded === true;
  // The map is the evidence to look at when the two sets of times differ.
  const [showMap, setShowMap] = useState(disagrees);
  const hasMap = stop.presence !== null && stop.coordinates !== null;

  const groups = [
    { charges: receivables, label: "Charged to customer" },
    ...carrierGroups(payables),
  ].filter((group) => group.charges.length > 0);

  return (
    <div className="grid gap-3.5">
      <h3 className="text-control font-semibold">{name}</h3>

      <div className="bg-wash border-border-soft grid gap-3 rounded-lg border px-3.5 py-3">
        <WaitSummary stop={stop} />

        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Recorded</dt>
          <dd>
            {stop.arrivedAt ? clock(stop.arrivedAt) : "—"} –{" "}
            {stop.departedAt ? clock(stop.departedAt) : "—"}
            <Aside>{recordedSourcesLabel(stop)}</Aside>
          </dd>
          <dt className="text-muted-foreground">Tracked</dt>
          <dd>
            {stop.presence ? (
              <>
                {clock(stop.presence.enteredAt)} –{" "}
                {stop.presence.exitedAt
                  ? clock(stop.presence.exitedAt)
                  : "still there"}
                <Aside>
                  {formatMinutes(stop.presence.dwellMinutes)} inside the arrival
                  area
                </Aside>
              </>
            ) : (
              <span className="text-muted-foreground">
                The truck was not seen at this stop
              </span>
            )}
          </dd>
        </dl>

        {disagrees && stop.presence ? (
          <p className="bg-warning-soft text-warning-text flex items-start gap-2 rounded-md px-3 py-2 text-sm text-pretty">
            <TriangleAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            Tracking shows {formatMinutes(stop.presence.dwellMinutes)} at the
            stop, over 30 minutes off the recorded times. Check before
            approving.
          </p>
        ) : null}

        {hasMap || stop.arrivedAt ? (
          <div className="text-control flex flex-wrap gap-x-4 gap-y-1 font-medium">
            {hasMap ? (
              <button
                aria-expanded={showMap}
                className={evidenceLink}
                onClick={() => setShowMap(!showMap)}
                type="button"
              >
                <MapIcon aria-hidden="true" className="size-3.5" />
                {showMap ? "Hide map" : "Show on map"}
              </button>
            ) : null}
            {stop.arrivedAt ? (
              <Link
                className={evidenceLink}
                search={(previous) => ({
                  ...previous,
                  replayAt: stop.arrivedAt ?? undefined,
                  tab: "overview",
                  trackingSession: undefined,
                })}
                to="."
              >
                <Play aria-hidden="true" className="size-3.5" />
                Replay at this stop
              </Link>
            ) : null}
          </div>
        ) : null}

        {showMap && stop.presence && stop.coordinates ? (
          <PresenceMap
            deliveryId={deliveryId}
            organizationId={organizationId}
            presence={stop.presence}
            stop={stop}
          />
        ) : null}
      </div>

      {groups.map((group) => (
        <section
          aria-label={group.label}
          className="overflow-hidden rounded-lg border"
          key={group.label}
        >
          <h4 className="bg-wash text-muted-foreground border-b px-3.5 py-2 text-xs font-medium">
            {group.label}
          </h4>
          <div className="divide-border-soft grid divide-y">
            {group.charges.map((accessorial) => (
              <AccessorialRow
                accessorial={accessorial}
                deliveryId={deliveryId}
                isPending={pendingIds.has(accessorial.id)}
                key={accessorial.id}
                onDecide={(decision) => onDecide(accessorial.id, decision)}
                organizationId={organizationId}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** What is owed, under the carrier it is owed to. */
function carrierGroups(payables: Accessorial[]) {
  const labels = [
    ...new Set(
      payables.map(({ carrierName }) => `Owed to ${carrierName ?? "carrier"}`)
    ),
  ];

  return labels.map((label) => ({
    charges: payables.filter(
      ({ carrierName }) => `Owed to ${carrierName ?? "carrier"}` === label
    ),
    label,
  }));
}

type AsideProps = { children: ReactNode };

/** What qualifies a time, after it on the same line. */
function Aside({ children }: AsideProps) {
  return children ? (
    <span className="text-muted-foreground"> · {children}</span>
  ) : null;
}

type WaitSummaryProps = { stop: AccessorialStop };

/**
 * The wait as one bar: the free time in grey, what is billable past it in
 * amber, with both said under it.
 */
function WaitSummary({ stop }: WaitSummaryProps) {
  if (!stop.wait) {
    return (
      <p className="text-muted-foreground text-sm">
        The wait is unknown until arrival and departure are recorded.
      </p>
    );
  }

  const { waitMinutes, freeMinutes, billableMinutes } = stop.wait;
  const freeUsed = Math.max(0, waitMinutes - billableMinutes);

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
        <span className="font-medium tabular-nums">
          Waited {formatMinutes(waitMinutes)}
        </span>
        <span className="text-muted-foreground tabular-nums">
          {formatMinutes(freeMinutes)} free
          {billableMinutes > 0 ? (
            <span className="text-foreground font-semibold">
              {" "}
              · {formatMinutes(billableMinutes)} billable
            </span>
          ) : null}
        </span>
      </div>
      <div
        aria-hidden="true"
        className="bg-track flex h-1.5 gap-0.5 overflow-hidden rounded-full"
      >
        {freeUsed > 0 ? (
          <span
            className="bg-mark-off h-full grow-(--minutes) basis-0"
            style={
              // SAFETY: React types style keys as CSS properties; a custom property is valid CSS.
              { "--minutes": freeUsed } as CSSProperties
            }
          />
        ) : null}
        {billableMinutes > 0 ? (
          <span
            className="bg-warning h-full grow-(--minutes) basis-0"
            style={
              // SAFETY: React types style keys as CSS properties; a custom property is valid CSS.
              { "--minutes": billableMinutes } as CSSProperties
            }
          />
        ) : null}
      </div>
    </div>
  );
}

const SOURCE_WORDS = {
  detected: "detected from location",
  driver: "tapped by the driver",
  broker: "entered by dispatch",
} as const;

/** Who recorded the times a charge rests on: "Arrival detected from location, departure tapped by the driver". */
function recordedSourcesLabel(
  stop: Pick<
    AccessorialStop,
    "arrivedAt" | "departedAt" | "arrivalSource" | "departureSource"
  >
) {
  const arrival =
    stop.arrivedAt && stop.arrivalSource
      ? SOURCE_WORDS[stop.arrivalSource]
      : null;

  const departure =
    stop.departedAt && stop.departureSource
      ? SOURCE_WORDS[stop.departureSource]
      : null;

  if (arrival && arrival === departure) {
    return `both ${arrival}`;
  }

  return [
    arrival ? `arrival ${arrival}` : null,
    departure ? `departure ${departure}` : null,
  ]
    .filter(Boolean)
    .join(", ");
}

type PresenceMapProps = {
  organizationId: string;
  deliveryId: string;
  stop: AccessorialStop;
  presence: NonNullable<AccessorialStop["presence"]>;
};

/**
 * The stop's arrival area with the positions recorded during the visit.
 * After the route's three-year purge there are no positions; the stored
 * times above remain.
 */
function PresenceMap({
  organizationId,
  deliveryId,
  stop,
  presence,
}: PresenceMapProps) {
  const { data: points = [] } = useQuery(
    trackingQueries.points(organizationId, deliveryId, null)
  );

  const from = Date.parse(presence.enteredAt);
  const to = Date.parse(presence.exitedAt ?? new Date().toISOString());

  // Positions captured during the visit (a time window, not a geometry test).
  const during = useMemo(
    () =>
      points
        .filter((point) => {
          const capturedAt = Date.parse(point.capturedAt);

          return capturedAt >= from && capturedAt <= to;
        })
        .map((point): MapPosition => [point.longitude, point.latitude]),
    [from, points, to]
  );

  if (!stop.coordinates) {
    return null;
  }

  return (
    <ArrivalAreaMap
      area={stop.arrivalArea}
      center={[stop.coordinates.longitude, stop.coordinates.latitude]}
      points={during}
    />
  );
}
