import type { CSSProperties } from "react";

import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

import type { DeliveryListItem } from "../deliveries.types";
import { formatAppointmentTimes } from "../shared/delivery-appointment-format";
import { deliveryWindowState } from "../shared/delivery-window-state";
import type { WindowBar, WindowTone } from "../shared/delivery-window-state";
import type { NextStopEtaData } from "../shared/next-stop-eta";
import { NextStopEtaLabel } from "../shared/next-stop-eta-label";
import { OffRouteLabel } from "../shared/off-route-label";
import { StoppedLabel } from "../shared/stopped-label";

export const windowLabelTones: Record<WindowTone, string> = {
  late: "text-destructive-text",
  later: "text-foreground",
  onsite: "text-success-text",
  open: "text-success-text",
  soon: "text-primary-text",
  unscheduled: "text-muted-foreground",
};

const segmentTone: Record<WindowTone, string> = {
  late: "bg-destructive",
  later: "bg-subtle-foreground",
  onsite: "bg-success",
  open: "bg-success",
  soon: "bg-info",
  unscheduled: "bg-subtle-foreground",
};

type DeliveriesWindowCellProps = {
  stop: NonNullable<DeliveryListItem["nextStop"]>;
  /** The driver's projected arrival; omitted or null while unknown. */
  eta?: NextStopEtaData | null;
  /** Minutes the truck has been off its route; null or omitted on route. */
  offRouteMinutes?: number | null;
  /** Minutes the truck has been stopped away from its stops; null or omitted otherwise. */
  stoppedMinutes?: number | null;
};

/**
 * The next stop's window: a label that leads with meaning, the stop-local
 * times, a bar from 4 h ago to 20 h ahead, and the ETA when known. Before the
 * client clock is known (SSR, hydration) only the times render.
 */
export function DeliveriesWindowCell({
  stop,
  eta,
  offRouteMinutes,
  stoppedMinutes,
}: DeliveriesWindowCellProps) {
  const now = useNow(60_000);
  const times = formatAppointmentTimes(stop);
  const state = now === null ? null : deliveryWindowState(stop, now);

  return (
    <div className="grid min-w-0 gap-1">
      <div className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap">
        {state ? (
          <span className={cn("font-medium", windowLabelTones[state.tone])}>
            {state.label}
          </span>
        ) : null}
        <span className="text-subtle-foreground truncate">
          {times ?? (state ? null : "Not scheduled")}
        </span>
      </div>
      {state?.bar ? <WindowTrack bar={state.bar} tone={state.tone} /> : null}
      {eta ? <NextStopEtaLabel className="text-xs" eta={eta} /> : null}
      {offRouteMinutes ? <OffRouteLabel minutes={offRouteMinutes} /> : null}
      {stoppedMinutes ? <StoppedLabel minutes={stoppedMinutes} /> : null}
    </div>
  );
}

type WindowTrackProps = {
  bar: WindowBar;
  tone: WindowTone;
};

function WindowTrack({ bar, tone }: WindowTrackProps) {
  return (
    <div
      aria-hidden="true"
      className="bg-track relative h-1 w-full rounded-full"
    >
      {bar.beyond ? (
        <span className="text-subtle-foreground absolute -top-1.5 -right-px text-xs leading-none">
          ›
        </span>
      ) : (
        <span
          className={cn(
            "absolute inset-y-0 left-(--window-start) w-(--window-width) rounded-full",
            segmentTone[tone]
          )}
          // SAFETY: CSS custom properties are valid style keys that React's
          // CSSProperties type does not list.
          style={
            {
              "--window-start": `${bar.startPercent}%`,
              "--window-width": `${bar.widthPercent}%`,
            } as CSSProperties
          }
        />
      )}
      <span
        className="bg-foreground absolute -inset-y-0.75 left-(--window-now) w-0.5 rounded-full"
        // SAFETY: as above, a custom property for the now tick.
        style={{ "--window-now": `${bar.nowPercent}%` } as CSSProperties}
      />
    </div>
  );
}
