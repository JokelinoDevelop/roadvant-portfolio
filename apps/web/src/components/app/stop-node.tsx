import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * How a stop stands on the journey: `done` (visited), `next` (the stop being
 * worked toward, on time), `at-risk` and `late` (that stop, by time state),
 * or `upcoming` (later in the plan).
 */
export type StopNodeState = "done" | "next" | "at-risk" | "late" | "upcoming";

const stateClasses: Record<StopNodeState, string> = {
  done: "border-foreground bg-foreground text-background",
  next: "border-info bg-info text-info-foreground ring-4 ring-info-soft",
  "at-risk":
    "border-warning bg-warning text-warning-foreground ring-4 ring-warning-soft",
  late: "border-destructive bg-destructive text-destructive-foreground ring-4 ring-destructive-soft",
  upcoming: "border-input bg-background text-muted-foreground",
};

const stateLabels: Record<StopNodeState, string> = {
  done: "visited",
  next: "next stop",
  "at-risk": "next stop, at risk",
  late: "next stop, late",
  upcoming: "later stop",
};

type StopNodeProps = {
  number: number;
  state: StopNodeState;
  className?: string;
};

/** A stop's number in a 24px circle, ticked once visited, ringed while next. */
export function StopNode({ number, state, className }: StopNodeProps) {
  return (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px] text-xs font-semibold tabular-nums",
        stateClasses[state],
        className
      )}
    >
      {state === "done" ? (
        <Check aria-hidden="true" className="size-[13px]" strokeWidth={3} />
      ) : (
        <span aria-hidden="true">{number}</span>
      )}
      <span className="sr-only">
        Stop {number}, {stateLabels[state]}
      </span>
    </span>
  );
}
