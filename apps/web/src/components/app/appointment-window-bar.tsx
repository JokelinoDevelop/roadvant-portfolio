import {
  formatDateInZone,
  formatShortDateTimeInZone,
  formatTimeInZone,
} from "@/lib/date-formatting";
import { cn } from "@/lib/utils";

import { appointmentWindowLayout } from "./appointment-window-layout";
import type {
  WindowBarLabel,
  WindowBarLabelKind,
} from "./appointment-window-layout";
import type { TimeState } from "./time-state";

/** A time state, or `done` once the stop is completed. */
export type WindowBarState = TimeState | "done";

const fillClasses: Record<WindowBarState, string> = {
  "on-time": "bg-info/30",
  "at-risk": "bg-warning/35",
  late: "bg-destructive/25",
  done: "bg-success/25",
};

const arrivalClasses: Record<WindowBarState, string> = {
  "on-time": "bg-success",
  "at-risk": "bg-warning",
  late: "bg-destructive-text",
  done: "bg-success",
};

type AppointmentWindowBarProps = {
  /** The appointment window, as ISO instants. */
  windowStart: string;
  windowEnd: string;
  /** The client clock; null during SSR and hydration, which hides "Now". */
  now: number | null;
  /** The expected arrival, when known. */
  expectedArrival?: string | null;
  state: WindowBarState;
  /** The stop's time zone, for the labels. */
  timeZone: string;
  className?: string;
};

/**
 * The appointment window on a time axis: the window as a band, a "Now" tick
 * and a dot for the expected arrival. An arrival outside the window is
 * labelled under its dot when there is room. A window far from now keeps
 * its width: "Now" waits at the bar's end, and once the window is more than
 * a day old its labels carry the date.
 */
export function AppointmentWindowBar({
  windowStart,
  windowEnd,
  now,
  expectedArrival,
  state,
  timeZone,
  className,
}: AppointmentWindowBarProps) {
  const startMs = Date.parse(windowStart);
  const endMs = Date.parse(windowEnd);
  const arrivalMs = expectedArrival ? Date.parse(expectedArrival) : null;

  const layout = appointmentWindowLayout({
    arrivalMs,
    endMs,
    nowMs: now,
    startMs,
  });

  const format = layout.showDates
    ? formatShortDateTimeInZone
    : formatTimeInZone;
  const startLabel = format(windowStart, timeZone);
  const endLabel = format(windowEnd, timeZone);
  const arrivalLabel = expectedArrival
    ? format(expectedArrival, timeZone)
    : null;

  const labelText: Record<WindowBarLabelKind, string | null> = {
    arrival: arrivalLabel ? `ETA ${arrivalLabel}` : null,
    end: endLabel,
    start: startLabel,
    window: windowRange(windowStart, windowEnd, timeZone, layout.showDates),
  };

  const accessibleLabel = [
    `Window ${startLabel} to ${endLabel}`,
    arrivalLabel ? `expected ${arrivalLabel}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div
      aria-label={accessibleLabel}
      className={cn("relative pt-5", className)}
      role="img"
    >
      <div className="bg-track relative h-1.5 rounded-[3px]">
        <span
          className={cn("absolute inset-y-0 rounded-[3px]", fillClasses[state])}
          style={{
            left: `${layout.band.left}%`,
            width: `${layout.band.width}%`,
          }}
        />
        {layout.now ? (
          <span
            className="bg-foreground absolute -top-1.5 -bottom-1.5 -ml-px w-0.5 rounded-[1px]"
            style={{ left: `${layout.now.position}%` }}
          >
            <span
              className={cn(
                "absolute bottom-[calc(100%+2px)] text-xs font-semibold whitespace-nowrap",
                labelAlignClasses[alignAtEnd(layout.now.position)]
              )}
            >
              Now
            </span>
          </span>
        ) : null}
        {layout.arrival ? (
          <span
            className={cn(
              "border-background absolute top-1/2 size-[13px] -translate-1/2 rounded-full border-[2.5px] shadow-[0_0_0_1px_var(--input)]",
              arrivalClasses[state]
            )}
            style={{ left: `${layout.arrival.position}%` }}
          />
        ) : null}
      </div>
      <div
        aria-hidden="true"
        className="text-muted-foreground relative mt-[7px] h-[18px] text-xs"
      >
        {layout.labels.map((label) => (
          <span
            className={cn(
              "absolute whitespace-nowrap",
              labelAlignClasses[label.align],
              label.kind === "arrival" && "font-semibold",
              label.kind === "arrival" &&
                (state === "late" ? "text-destructive-text" : "text-foreground")
            )}
            key={label.kind}
            style={{ left: `${label.position}%` }}
          >
            {labelText[label.kind]}
          </span>
        ))}
      </div>
    </div>
  );
}

const labelAlignClasses: Record<WindowBarLabel["align"], string> = {
  center: "-translate-x-1/2",
  end: "-translate-x-full",
  start: "",
};

/** "Now" over a mark at either end of the bar reads inward. */
function alignAtEnd(position: number): WindowBarLabel["align"] {
  if (position <= 0) {
    return "start";
  }

  return position >= 100 ? "end" : "center";
}

/** Start and end in one label: "8:00 – 10:00 AM", dated when asked. */
function windowRange(
  windowStart: string,
  windowEnd: string,
  timeZone: string,
  showDates: boolean
) {
  const startTime = formatTimeInZone(windowStart, timeZone);
  const endTime = formatTimeInZone(windowEnd, timeZone);

  if (!showDates) {
    return `${startTime} – ${endTime}`;
  }

  const sameDay =
    formatDateInZone(windowStart, timeZone) ===
    formatDateInZone(windowEnd, timeZone);

  return sameDay
    ? `${formatShortDateTimeInZone(windowStart, timeZone)} – ${endTime}`
    : `${formatShortDateTimeInZone(windowStart, timeZone)} – ${formatShortDateTimeInZone(windowEnd, timeZone)}`;
}
