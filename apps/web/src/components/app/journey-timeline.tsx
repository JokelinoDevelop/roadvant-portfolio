import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { StopNode } from "./stop-node";
import type { StopNodeState } from "./stop-node";

type JourneyTimelineProps = {
  children: ReactNode;
  "aria-label"?: string;
  className?: string;
};

/**
 * One timeline for a load's stops and the drives between them, in plan
 * order: stops are numbered circles, drives small dots, joined by a rail
 * that is solid up to where the load is now.
 */
export function JourneyTimeline({
  children,
  "aria-label": ariaLabel,
  className,
}: JourneyTimelineProps) {
  return (
    <ol aria-label={ariaLabel} className={cn("flex flex-col", className)}>
      {children}
    </ol>
  );
}

type RailProps = {
  marker: ReactNode;
  /** The rail below this row is solid (travelled) rather than pale. */
  travelled: boolean;
  /** No rail below the last row. */
  last?: boolean;
  /** Where the marker sits against the row's first line. */
  markerOffset: "stop" | "event";
};

function Rail({ marker, travelled, last = false, markerOffset }: RailProps) {
  return (
    <div className="flex w-6 shrink-0 flex-col items-center">
      <span className={markerOffset === "event" ? "pt-1" : undefined}>
        {marker}
      </span>
      {last ? null : (
        <span
          aria-hidden="true"
          className={cn(
            "mt-1 min-h-[18px] w-0.5 flex-1",
            travelled ? "bg-foreground" : "bg-border"
          )}
        />
      )}
    </div>
  );
}

type TimelineStopProps = {
  number: number;
  state: StopNodeState;
  travelled: boolean;
  last?: boolean;
  /** The stop's name and status chip. */
  title: ReactNode;
  /** "Pickup · Today 8:12–10:12 AM PST". */
  subtitle?: ReactNode;
  /** On the name's right: the stop's "More" menu. */
  action?: ReactNode;
  children?: ReactNode;
  id?: string;
  "aria-label"?: string;
};

/** A stop on the journey: its circle, name line, and whatever detail it needs. */
export function TimelineStop({
  number,
  state,
  travelled,
  last,
  title,
  subtitle,
  action,
  children,
  id,
  "aria-label": ariaLabel,
}: TimelineStopProps) {
  return (
    <li aria-label={ariaLabel} className="flex scroll-mt-6 gap-3.5" id={id}>
      <Rail
        last={last}
        marker={<StopNode number={number} state={state} />}
        markerOffset="stop"
        travelled={travelled}
      />
      <div className={cn("min-w-0 flex-1", last ? "pb-0" : "pb-6")}>
        <div className="flex items-start justify-between gap-2">
          <h3 className="flex min-h-6 min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-base leading-snug font-semibold">
            {title}
          </h3>
          {action}
        </div>
        {subtitle ? (
          <p className="text-muted-foreground text-control mt-1.5">
            {subtitle}
          </p>
        ) : null}
        {children ? (
          <div className="mt-2 grid grid-cols-1 gap-3">{children}</div>
        ) : null}
      </div>
    </li>
  );
}

/** An event's dot: `done` black, `late` red, `waiting` an ochre ring, `planned` hollow. */
export type TimelineEventTone = "done" | "late" | "waiting" | "planned";

const dotClasses: Record<TimelineEventTone, string> = {
  done: "border-foreground bg-foreground",
  late: "border-destructive bg-destructive",
  waiting: "border-warning bg-background ring-4 ring-warning-soft",
  planned: "border-mark-off bg-background",
};

type TimelineEventProps = {
  tone: TimelineEventTone;
  travelled: boolean;
  last?: boolean;
  title: ReactNode;
  detail?: ReactNode;
  /** When it happened, already formatted; right-aligned in mono. */
  time?: ReactNode;
  /** Muted title, for a leg still to drive ("In transit") or the end ("Delivered"). */
  quiet?: boolean;
};

/** Something that happened (or is still to happen) between stops. */
export function TimelineEvent({
  tone,
  travelled,
  last,
  title,
  detail,
  time,
  quiet = false,
}: TimelineEventProps) {
  return (
    <li className="flex gap-3.5">
      <Rail
        last={last}
        marker={
          <span
            aria-hidden="true"
            className={cn(
              "mx-[7px] block size-2.5 rounded-full border-2",
              dotClasses[tone]
            )}
          />
        }
        markerOffset="event"
        travelled={travelled}
      />
      <div
        className={cn(
          "flex min-w-0 flex-1 items-baseline justify-between gap-3",
          last ? "pb-0" : "pb-4"
        )}
      >
        <div className="min-w-0">
          <p
            className={cn(
              "text-sm",
              quiet ? "text-muted-foreground" : "font-medium"
            )}
          >
            {title}
          </p>
          {detail ? (
            <p className="text-muted-foreground text-meta mt-0.5">{detail}</p>
          ) : null}
        </div>
        {time ? (
          <span className="text-muted-foreground shrink-0 font-mono text-xs whitespace-nowrap">
            {time}
          </span>
        ) : null}
      </div>
    </li>
  );
}

type StopNoteProps = { children: ReactNode };

/** The stop's instructions, as a quiet boxed note. */
export function StopNote({ children }: StopNoteProps) {
  return (
    <p className="bg-wash text-control rounded-md px-3 py-2 leading-normal wrap-break-word whitespace-pre-wrap">
      {children}
    </p>
  );
}
