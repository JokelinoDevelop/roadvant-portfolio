import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import type { TimeState } from "./time-state";

/** A time state, plus the accent ("Next") and neutral ("Draft"). */
export type StatusTone = TimeState | "accent" | "neutral";

const badgeVariants = {
  "on-time": "success",
  "at-risk": "warning",
  late: "destructive",
  accent: "info",
  neutral: "secondary",
} as const;

type StatusBadgeProps = {
  tone: StatusTone;
  children: ReactNode;
  className?: string;
};

/** A load's overall state as a filled pill: "On time", "Late 1h 20m". */
export function StatusBadge({ tone, children, className }: StatusBadgeProps) {
  return (
    <Badge className={className} variant={badgeVariants[tone]}>
      {children}
    </Badge>
  );
}

/** A dot's colour; `off` is a person or thing that is unavailable. */
export type StatusDotTone = StatusTone | "off";

const dotClasses: Record<StatusDotTone, string> = {
  "on-time": "bg-success",
  "at-risk": "bg-warning",
  late: "bg-destructive-text",
  accent: "bg-info",
  neutral: "bg-muted-foreground",
  off: "bg-mark-off",
};

type StatusDotProps = {
  tone: StatusDotTone;
  className?: string;
};

/** A 7px dot that colours a legend entry, a chip or a group header. */
export function StatusDot({ tone, className }: StatusDotProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-[7px] shrink-0 rounded-full",
        dotClasses[tone],
        className
      )}
    />
  );
}

type StatusChipProps = {
  tone: StatusDotTone;
  children: ReactNode;
  className?: string;
};

/**
 * A reason or a person's state as a white bordered chip led by a dot:
 * "Declined by driver", "Available". `off` greys the words as well.
 */
export function StatusChip({ tone, children, className }: StatusChipProps) {
  return (
    <Badge
      className={cn(
        "in-data-[slot=table-cell]:text-control in-data-[slot=table-cell]:border-transparent in-data-[slot=table-cell]:bg-transparent in-data-[slot=table-cell]:px-0",
        tone === "off" && "text-subtle-foreground",
        className
      )}
      variant="chip"
    >
      <StatusDot className="size-1.5" tone={tone} />
      {children}
    </Badge>
  );
}

type StatusLegendItemProps = {
  tone: StatusDotTone;
  children: ReactNode;
};

/** A dot and its meaning, for legends: "● On time". */
export function StatusLegendItem({ tone, children }: StatusLegendItemProps) {
  return (
    <span className="text-control inline-flex items-center gap-1.5">
      <StatusDot tone={tone} />
      {children}
    </span>
  );
}
