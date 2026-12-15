import type { StatusTone } from "@/components/app/status-badge";

import type { ScheduleLoadState } from "./schedule-load-state";

type ScheduleTone = {
  /** The bar's fill and outline. */
  block: string;
  /** The load number's colour, on the bar or beside it. */
  text: string;
  /** The state's pill in the load's card. */
  badge: StatusTone;
};

const assigned: ScheduleTone = {
  badge: "accent",
  block: "bg-info-soft border-info/30",
  text: "text-primary-text",
};

// A dashed outline: the driver has not said yes.
const unconfirmed: ScheduleTone = {
  badge: "accent",
  block: "bg-info-soft border-primary-text/50 border-dashed",
  text: "text-primary-text",
};

export const scheduleTones: Record<ScheduleLoadState, ScheduleTone> = {
  assigned,
  delivered: {
    badge: "neutral",
    block: "bg-muted border-border",
    text: "text-muted-foreground",
  },
  late: {
    badge: "late",
    block: "bg-destructive-soft border-destructive/30",
    text: "text-destructive-text",
  },
  offered: unconfirmed,
  on_the_road: assigned,
  planned: unconfirmed,
  running_late: {
    badge: "at-risk",
    block: "bg-warning-soft border-warning/50",
    text: "text-warning-text",
  },
  // Hollow: the load is nobody's yet.
  unassigned: {
    badge: "at-risk",
    block: "bg-card border-warning",
    text: "text-foreground",
  },
};
