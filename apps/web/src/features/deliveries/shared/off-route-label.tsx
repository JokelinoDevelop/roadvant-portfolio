import { Route } from "lucide-react";

import { cn } from "@/lib/utils";

import { formatWindowDuration } from "./delivery-window-state";

const MINUTE_MS = 60_000;

/** "Off route 25 min": a fact beside the ETA, not an alert (detours for fuel and rest are normal). */
export function offRouteText(minutes: number) {
  return `Off route ${formatWindowDuration(minutes * MINUTE_MS, "floor")}`;
}

type OffRouteLabelProps = { minutes: number; className?: string };

export function OffRouteLabel({ minutes, className }: OffRouteLabelProps) {
  return (
    <span
      className={cn(
        "text-warning-text inline-flex items-center gap-1 text-xs",
        className
      )}
      title="The truck has been more than 8 km from the route to the next stop."
    >
      <Route aria-hidden="true" className="size-3" />
      {offRouteText(minutes)}
    </span>
  );
}
