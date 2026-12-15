import { cn } from "@/lib/utils";

import type { TimeState } from "./time-state";

export const progressStages = [
  "booked",
  "dispatched",
  "at_pickup",
  "in_transit",
  "delivered",
] as const;

export type ProgressStage = (typeof progressStages)[number];

export const progressStageLabels: Record<ProgressStage, string> = {
  booked: "Booked",
  dispatched: "Dispatched",
  at_pickup: "At pickup",
  in_transit: "In transit",
  delivered: "Delivered",
};

const timeStateLabels: Record<TimeState, string> = {
  "on-time": "on time",
  "at-risk": "at risk",
  late: "late",
};

const ringClasses: Record<TimeState, string> = {
  "on-time": "border-success",
  "at-risk": "border-warning",
  late: "border-destructive-text",
};

type ProgressTrackProps = {
  stage: ProgressStage;
  /** Colours the current stage's ring; ignored once delivered. */
  state: TimeState;
  /** Shows the stage's name under the track, as in a table row. */
  showLabel?: boolean;
  /** The caller's own words for where the load stands, instead of the stage's name. */
  label?: string;
  className?: string;
};

/**
 * The five stages of a load as dots on a line. Finished stages are solid;
 * the current one is a ring in its time state's colour. A delivered load is
 * solid end to end.
 */
export function ProgressTrack({
  stage,
  state,
  showLabel = false,
  label = progressStageLabels[stage],
  className,
}: ProgressTrackProps) {
  const currentIndex = progressStages.indexOf(stage);
  const delivered = stage === "delivered";
  const accessibleLabel = delivered
    ? label
    : `${label}, ${timeStateLabels[state]}`;

  return (
    <div className={cn("grid w-fit gap-1", className)}>
      <div
        aria-label={accessibleLabel}
        className="flex h-3 w-[108px] shrink-0 items-center"
        role="img"
      >
        {progressStages.map((step, index) => {
          const done = delivered || index < currentIndex;
          const current = !delivered && index === currentIndex;

          return (
            <span className="contents" key={step}>
              {index > 0 ? (
                <span
                  className={cn(
                    "h-0.5 flex-1",
                    done || current ? "bg-foreground" : "bg-track-line"
                  )}
                />
              ) : null}
              <span
                className={cn(
                  "shrink-0 rounded-full",
                  current
                    ? cn(
                        "bg-background size-[11px] border-[3px]",
                        ringClasses[state]
                      )
                    : "size-[7px]",
                  !current && (done ? "bg-foreground" : "bg-mark-off")
                )}
              />
            </span>
          );
        })}
      </div>
      {showLabel ? (
        <span aria-hidden="true" className="text-muted-foreground text-meta">
          {label}
        </span>
      ) : null}
    </div>
  );
}
