import type { StopVisitsResponseDtoOutput } from "@roadvant/api-client";
import type { UseQueryResult } from "@tanstack/react-query";

import { DataTableError } from "@/components/table/data-table-error";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import type { DeliveryDetail } from "../deliveries.types";
import { formatStopClock } from "../stops/stop-clock";
import {
  getStopDisplayName,
  isStopComplete,
  sortAndNumberStopsByPosition,
} from "../stops/stop-format";
import { tripSection, tripSectionHeading } from "./trip-section";
import { formatMinutes } from "./trip-stats/trip-stats-format";

type StopVisit = StopVisitsResponseDtoOutput["data"][number];

type StopVisitsListProps = {
  delivery: DeliveryDetail;
  visitsQuery: UseQueryResult<StopVisit[]>;
};

function minutesBetween(from: string, to: string) {
  return Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 60_000));
}

/**
 * When the truck was inside each stop's arrival area, as detected from the
 * driver's location: facts recorded by the geofence engine, independent of
 * the arrival and departure the driver or broker recorded.
 */
export function StopVisitsList({ delivery, visitsQuery }: StopVisitsListProps) {
  const visits = visitsQuery.data;

  if (!visits) {
    return visitsQuery.isError ? (
      <DataTableError
        description="Check your connection and try loading detected visits again."
        error={visitsQuery.error}
        onRetry={() => {
          visitsQuery.refetch();
        }}
        title="Couldn't load detected visits"
      />
    ) : (
      <Skeleton aria-label="Loading detected visits" className="h-16" />
    );
  }

  const stops = sortAndNumberStopsByPosition(delivery.stops);

  return (
    <section aria-labelledby="stop-visits-heading" className={tripSection}>
      <h3 className={tripSectionHeading} id="stop-visits-heading">
        Time at stops
      </h3>
      {visits.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          The driver&apos;s phone has not been seen at a stop yet.
        </p>
      ) : (
        <ol className="grid gap-3 text-sm">
          {stops.map(({ stop, number }) => (
            <StopVisitRow
              key={stop.id}
              number={number}
              stop={stop}
              visits={visits.filter((visit) => visit.stopId === stop.id)}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

type StopVisitRowProps = {
  stop: DeliveryDetail["stops"][number];
  number: number;
  visits: StopVisit[];
};

/**
 * One stop of the plan: how long the truck was there in all, and from when
 * to when. A stop without a visit says whether the truck is still to come.
 */
function StopVisitRow({ stop, number, visits }: StopVisitRowProps) {
  const visited = visits.length > 0;

  const minutes = visits.reduce(
    (total, visit) =>
      total +
      minutesBetween(visit.enteredAt, visit.exitedAt ?? visit.lastInsideAt),
    0
  );

  return (
    <li className="flex items-start gap-2.5">
      <span
        aria-hidden="true"
        className={cn(
          "text-2xs mt-px inline-grid size-5 shrink-0 place-items-center rounded-full font-semibold tabular-nums",
          visited
            ? "bg-primary text-primary-foreground"
            : "bg-wash text-muted-foreground border"
        )}
      >
        {number}
      </span>
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p
          className={cn(
            "truncate font-medium",
            !visited && "text-muted-foreground"
          )}
          title={getStopDisplayName(stop, number)}
        >
          {getStopDisplayName(stop, number)}
        </p>
        {visited ? (
          visits.map((visit) => (
            <p
              className="text-muted-foreground text-xs tabular-nums"
              key={visit.id}
            >
              {formatStopClock(visit.enteredAt, stop)} –{" "}
              {visit.exitedAt
                ? formatStopClock(visit.exitedAt, stop)
                : "still there"}
            </p>
          ))
        ) : (
          <p className="text-muted-foreground text-xs">
            {isStopComplete(stop)
              ? "The driver's phone was not seen here"
              : "Not reached yet"}
          </p>
        )}
      </div>
      {visited ? (
        <span className="font-medium tabular-nums">
          {formatMinutes(minutes)}
        </span>
      ) : null}
    </li>
  );
}
