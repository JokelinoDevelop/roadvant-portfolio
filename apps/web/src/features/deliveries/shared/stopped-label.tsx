import { Clock } from "lucide-react";

import { cn } from "@/lib/utils";

import { formatWindowDuration } from "./delivery-window-state";

const MINUTE_MS = 60_000;

/** "Stopped 40 min": a fact beside the ETA, not an alert (drivers take required breaks). */
export function stoppedText(minutes: number) {
  return `Stopped ${formatWindowDuration(minutes * MINUTE_MS, "floor")}`;
}

type StoppedLabelProps = { minutes: number; className?: string };

export function StoppedLabel({ minutes, className }: StoppedLabelProps) {
  return (
    <span
      className={cn(
        "text-muted-foreground inline-flex items-center gap-1 text-xs",
        className
      )}
      title="The truck has stayed in one place away from its stops and your zones."
    >
      <Clock aria-hidden="true" className="size-3" />
      {stoppedText(minutes)}
    </span>
  );
}
