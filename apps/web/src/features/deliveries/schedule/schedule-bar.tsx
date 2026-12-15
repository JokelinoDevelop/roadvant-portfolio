import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { CSSProperties } from "react";

import { Lane } from "@/components/app/lane";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { formatShortDateTimeInZone } from "@/lib/date-formatting";
import { cn } from "@/lib/utils";

import { deliveriesQueries } from "../deliveries.queries";
import type { ScheduleBar } from "./schedule-grid";
import {
  scheduleLane,
  scheduleLaneLabel,
  scheduleLoadState,
  scheduleLoadStateLabels,
} from "./schedule-load-state";
import { scheduleTones } from "./schedule-tones";
import type { ScheduledLoad } from "./schedule.queries";

/** Where the load's number and lane sit: on its bar, or beside a short one. */
function labelPlacement({ blockLeftPercent, blockWidthPercent }: ScheduleBar) {
  if (blockWidthPercent >= 99.5) {
    return "inside";
  }

  return blockLeftPercent > 0.5 ? "before" : "after";
}

const labelClasses = {
  after:
    "right-0 left-[calc(max(var(--block-width),6px)+6px)] justify-start pr-1",
  before: "left-0 right-[calc(100%-var(--block-left)+6px)] justify-end pl-1",
  inside: "inset-x-0 justify-start px-2",
};

type ScheduleBarButtonProps = {
  bar: ScheduleBar;
  /** The bar's distance from the top of its row, in pixels. */
  top: number;
  now: number;
  timeZone: string;
  organizationId: string;
  onOpen: () => void;
  onAssignDriver: () => void;
};

/**
 * A load on its driver's row: a bar as long as its time on the road, with
 * its number and lane on it or beside it. Pressing it opens the load's card.
 */
export function ScheduleBarButton({
  bar,
  top,
  now,
  timeZone,
  organizationId,
  onOpen,
  onAssignDriver,
}: ScheduleBarButtonProps) {
  const [open, setOpen] = useState(false);
  const { load } = bar;
  const state = scheduleLoadState(load);
  const tone = scheduleTones[state];
  const lane = scheduleLaneLabel(load);
  const placement = labelPlacement(bar);

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        render={
          <button
            aria-label={`${load.loadNumber}${lane ? `, ${lane}` : ""}, ${scheduleLoadStateLabels[state]}`}
            className="group/bar focus-visible:ring-ring/50 hover:bg-foreground/5 data-popup-open:bg-foreground/5 absolute top-(--bar-top) left-(--bar-left) h-6 w-[calc(var(--bar-width)-4px)] cursor-pointer rounded-md text-left text-xs outline-none focus-visible:ring-2"
            style={
              // SAFETY: React types style keys as CSS properties; a custom property is valid CSS.
              {
                "--bar-left": `${bar.leftPercent}%`,
                "--bar-top": `${top}px`,
                "--bar-width": `${bar.widthPercent}%`,
                "--block-left": `${bar.blockLeftPercent}%`,
                "--block-width": `${bar.blockWidthPercent}%`,
              } as CSSProperties
            }
            type="button"
          />
        }
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-y-0 left-(--block-left) w-(--block-width) min-w-1.5 rounded-md border group-hover/bar:brightness-95",
            bar.startsBefore && "rounded-l-none border-l-0",
            bar.endsAfter && "rounded-r-none border-r-0",
            tone.block
          )}
        />
        <span
          className={cn(
            "absolute inset-y-0 flex min-w-0 items-center gap-1.5",
            labelClasses[placement]
          )}
        >
          <span className={cn("shrink-0 font-mono font-semibold", tone.text)}>
            {load.loadNumber}
          </span>
          <span
            className={cn(
              "truncate",
              placement === "inside"
                ? cn(tone.text, "opacity-80")
                : "text-muted-foreground"
            )}
          >
            {lane}
          </span>
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <div className="grid gap-3 p-1">
          <PopoverHeader>
            <div className="flex items-center justify-between gap-2">
              <PopoverTitle>
                <span className="font-mono">{load.loadNumber}</span>
              </PopoverTitle>
              <StatusBadge tone={tone.badge}>
                {scheduleLoadStateLabels[state]}
              </StatusBadge>
            </div>
            <PopoverDescription>{load.customer.name}</PopoverDescription>
          </PopoverHeader>
          <LoadLane load={load} />
          <LoadTimes load={load} now={now} timeZone={timeZone} />
          <LoadActions
            load={load}
            onAssignDriver={() => {
              setOpen(false);
              onAssignDriver();
            }}
            onOpen={onOpen}
            organizationId={organizationId}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

function LoadLane({ load }: { load: ScheduledLoad }) {
  const { origin, destination } = scheduleLane(load);

  if (origin && destination && origin !== destination) {
    return <Lane destination={destination} layout="inline" origin={origin} />;
  }

  const place = origin ?? destination;

  return place ? <p className="font-medium">{place}</p> : null;
}

/** How far the page's clock may trail the API's. */
const CLOCK_SLACK_MS = 2 * 60_000;

type LoadTimesProps = {
  load: ScheduledLoad;
  now: number;
  timeZone: string;
};

/**
 * When the load's first window opens and when it is off the truck. An open
 * load past its last window has no end to give: its state says it is late.
 */
function LoadTimes({ load, now, timeZone }: LoadTimesProps) {
  const completed = load.status === "completed";

  // Out for a driver or on the road past its last window, the API ends the
  // load at the moment it answered; `now` here ticks by the minute.
  const overdue =
    (load.status === "awaiting_driver" || load.status === "active") &&
    Date.parse(load.endAt) <= now + CLOCK_SLACK_MS;

  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
      <dt className="text-muted-foreground">First stop</dt>
      <dd>{formatShortDateTimeInZone(load.startAt, timeZone)}</dd>
      {overdue ? null : (
        <>
          <dt className="text-muted-foreground">
            {completed ? "Delivered" : "Last stop"}
          </dt>
          <dd>{formatShortDateTimeInZone(load.endAt, timeZone)}</dd>
        </>
      )}
    </dl>
  );
}

type LoadActionsProps = {
  load: ScheduledLoad;
  organizationId: string;
  onOpen: () => void;
  onAssignDriver: () => void;
};

/**
 * Open the load, and for one nobody has, give it a driver from here. The
 * load itself says whether this person may: it is read once the card opens.
 */
function LoadActions({
  load,
  organizationId,
  onOpen,
  onAssignDriver,
}: LoadActionsProps) {
  const needsDriver =
    load.assignment.kind === "unassigned" && load.status !== "completed";

  const detail = useQuery({
    ...deliveriesQueries.detail(organizationId, load.id),
    enabled: needsDriver,
  });

  // Shown while the load is read, so the buttons do not move when it arrives.
  const mayAssign =
    needsDriver &&
    (detail.isPending ||
      detail.data?.allowedActions.includes("send_request") === true);

  return (
    <div className="flex gap-2">
      {mayAssign ? (
        <Button
          className="flex-1"
          disabled={!detail.data}
          onClick={onAssignDriver}
          size="sm"
        >
          {detail.data?.currentRequest
            ? "Pick another driver"
            : "Assign driver"}
        </Button>
      ) : null}
      <Button
        className={cn(!mayAssign && "flex-1")}
        onClick={onOpen}
        size="sm"
        variant={mayAssign ? "outline" : "default"}
      >
        Open load
      </Button>
    </div>
  );
}
