import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** `current` is the step in progress; `late` is a current step behind time. */
export type StepMarkerState = "done" | "current" | "late" | "upcoming";

const markerClasses: Record<StepMarkerState, string> = {
  done: "border-foreground bg-foreground text-background",
  current: "border-info bg-info text-info-foreground ring-4 ring-info-soft",
  late: "border-destructive-text bg-destructive-text text-destructive-foreground ring-4 ring-destructive-soft",
  upcoming: "border-input bg-background text-muted-foreground",
};

type StepMarkerProps = {
  state: StepMarkerState;
  /** The step's number; a finished step shows a check instead. */
  number: number;
  className?: string;
};

/** A 24px numbered circle for a journey step or a stop on a timeline. */
export function StepMarker({ state, number, className }: StepMarkerProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px] text-xs font-semibold",
        markerClasses[state],
        className
      )}
    >
      {state === "done" ? (
        <Check className="size-[13px]" strokeWidth={2.5} />
      ) : (
        number
      )}
    </span>
  );
}

const dotClasses: Record<StepMarkerState, string> = {
  done: "border-foreground bg-foreground",
  current: "border-info bg-background ring-4 ring-info-soft",
  late: "border-destructive-text bg-destructive-text ring-4 ring-destructive-soft",
  upcoming: "border-mark-off bg-background",
};

type StepDotProps = { state: StepMarkerState; className?: string };

/** A 10px dot for a timeline row between stops, such as "On the road". */
export function StepDot({ state, className }: StepDotProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-2.5 shrink-0 rounded-full border-2",
        dotClasses[state],
        className
      )}
    />
  );
}

type StepRailLineProps = {
  /** Solid once the stretch it stands for is behind the shipment. */
  done: boolean;
  className?: string;
};

/** The 2px line that joins two markers on a timeline rail. */
export function StepRailLine({ done, className }: StepRailLineProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "w-0.5 flex-1",
        done ? "bg-foreground" : "bg-track",
        className
      )}
    />
  );
}

const stateWording: Record<StepMarkerState, string> = {
  done: ", done",
  current: ", in progress",
  late: ", running late",
  upcoming: ", not yet",
};

export type JourneyStep = {
  label: string;
  /** One line under the label: a time, a distance, a state. */
  detail?: ReactNode;
  state: StepMarkerState;
};

type JourneyStepsProps = {
  steps: JourneyStep[];
  /** Read by screen readers in place of the drawn track. */
  "aria-label": string;
  className?: string;
};

/**
 * A few large numbered steps joined by a line, each with a label and one
 * line of detail: "Picked up · Today 6:05 AM". The line after a finished
 * step is solid.
 */
export function JourneySteps({
  steps,
  "aria-label": ariaLabel,
  className,
}: JourneyStepsProps) {
  return (
    <ol aria-label={ariaLabel} className={cn("flex", className)}>
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;

        return (
          <li
            className={cn(
              "flex min-w-0 flex-col gap-1.5",
              isLast ? "flex-none" : "flex-1"
            )}
            key={step.label}
          >
            <div className="flex items-center">
              <StepMarker number={index + 1} state={step.state} />
              {isLast ? null : (
                <span
                  aria-hidden="true"
                  className={cn(
                    "mx-2 h-0.5 flex-1",
                    step.state === "done" ? "bg-foreground" : "bg-track"
                  )}
                />
              )}
            </div>
            <div className="min-w-0 pr-2">
              <p className="text-sm font-medium">
                {step.label}
                <span className="sr-only">{stateWording[step.state]}</span>
              </p>
              {step.detail ? (
                <p className="text-muted-foreground text-xs">{step.detail}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
