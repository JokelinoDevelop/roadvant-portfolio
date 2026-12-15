import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { AppointmentWindowBar } from "@/components/app/appointment-window-bar";
import { Lane } from "@/components/app/lane";
import { SectionCard } from "@/components/app/section-card";
import { StatusBadge } from "@/components/app/status-badge";
import type { TimeState } from "@/components/app/time-state";
import { deliveriesQueries } from "@/features/deliveries/deliveries.queries";
import type { DeliveryListItem } from "@/features/deliveries/deliveries.types";
import {
  nextStopTiming,
  placeLabel,
  upcomingStop,
} from "@/features/deliveries/dispatch/dispatch-row";
import { deliveryTimeState } from "@/features/deliveries/shared/delivery-stage";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

import { rosterDriversQueries } from "../roster-drivers.queries";
import type { RosterDriver } from "../roster-drivers.types";
import { availabilityLabels } from "../shared/roster-driver-availability";
import {
  isPlacedRosterDriver,
  rosterDriverLocation,
} from "../shared/roster-driver-location";
import { rosterDriverOpenLoadsParams } from "./roster-driver-loads";
import { RosterDriverMiniMap } from "./roster-driver-mini-map";

const timeStateLabels: Record<TimeState, string> = {
  "on-time": "On time",
  "at-risk": "At risk",
  late: "Late",
};

const timingClasses: Record<TimeState, string> = {
  "on-time": "text-foreground",
  "at-risk": "text-warning-text",
  late: "text-destructive-text",
};

type RosterDriverRightNowProps = {
  organizationId: string;
  driver: RosterDriver;
};

/**
 * What the driver is doing and where they are: the load they run, whether
 * it is on time and the next stop's window against now, beside a small map
 * of their truck. A free driver shows where they are free. Nothing for a
 * driver with no load and no known place.
 */
export function RosterDriverRightNow({
  organizationId,
  driver,
}: RosterDriverRightNowProps) {
  const { data } = useQuery(
    deliveriesQueries.list(
      organizationId,
      rosterDriverOpenLoadsParams(driver.id)
    )
  );

  // Archived drivers take no loads and are not placed.
  const positions = useQuery({
    ...rosterDriversQueries.positions(organizationId),
    enabled: driver.archivedAt === null,
  });

  const located = positions.data?.find(({ id }) => id === driver.id);

  const deliveryId =
    driver.availability.status === "on_load"
      ? driver.availability.delivery?.id
      : undefined;

  const row = data?.data.find((delivery) => delivery.id === deliveryId);
  const location = located ? rosterDriverLocation(located) : null;
  const placed = located && isPlacedRosterDriver(located) ? located : null;

  if (!row && !location?.place) {
    return null;
  }

  return (
    <SectionCard
      action={
        row ? (
          <Link
            className="text-primary-text text-control inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
            params={{ id: row.id }}
            to="/deliveries/$id"
          >
            Open load
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        ) : null
      }
      title="Right now"
    >
      <div
        className={cn(
          "grid gap-4",
          placed && "lg:grid-cols-[minmax(0,1fr)_18rem]"
        )}
      >
        <div className="grid min-w-0 content-start gap-4">
          {row ? (
            <RunningLoad row={row} />
          ) : (
            <div className="grid gap-1.5">
              <span className="text-muted-foreground text-control">
                {availabilityLabels[driver.availability.status]}
              </span>
              <span className="text-xl font-medium tracking-tight">
                {location?.place}
              </span>
            </div>
          )}
          {/* On a load the place is the load's end, already in its lane. */}
          {location?.source ? (
            <p className="text-muted-foreground text-control">
              {location.source}
            </p>
          ) : null}
        </div>
        {placed ? (
          <RosterDriverMiniMap
            className="lg:h-full lg:min-h-48"
            driver={placed}
          />
        ) : null}
      </div>
    </SectionCard>
  );
}

type RunningLoadProps = { row: DeliveryListItem };

/** The load being run: its lane, time state and next stop's window. */
function RunningLoad({ row }: RunningLoadProps) {
  const now = useNow(30_000);
  const state = deliveryTimeState(row);
  const stop = upcomingStop(row);
  const origin = placeLabel(row.origin);
  const destination = placeLabel(row.destination);

  return (
    <>
      <div className="grid gap-1.5">
        <div className="text-muted-foreground text-control flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-foreground font-mono">{row.loadNumber}</span>
          <span>{row.customer.name}</span>
          <StatusBadge tone={state}>{timeStateLabels[state]}</StatusBadge>
        </div>
        {origin && destination ? (
          <Lane
            className="text-xl tracking-tight"
            destination={destination}
            layout="inline"
            origin={origin}
          />
        ) : null}
      </div>
      {stop ? (
        <div className="border-border-soft grid grid-cols-[minmax(0,1fr)] gap-2 border-t pt-4">
          <div className="text-control flex items-baseline justify-between gap-3">
            <span className="text-muted-foreground truncate">
              {stop.type === "pickup" ? "Pickup" : "Drop-off"} ·{" "}
              {stop.locationName ?? "Unnamed stop"}
            </span>
            <span
              className={cn("shrink-0 font-semibold", timingClasses[state])}
            >
              {now === null ? null : nextStopTiming(stop, now)}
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
      ) : null}
    </>
  );
}
