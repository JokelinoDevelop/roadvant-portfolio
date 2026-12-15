import { TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMiles } from "@/lib/distance-format";
import { cn } from "@/lib/utils";

import { offRouteText } from "../shared/off-route-label";
import { stoppedText } from "../shared/stopped-label";
import type { TrackingStatus } from "./tracking-map-geometry";
import type { TrackingLoadState } from "./use-tracking-points";

type TrackingPillProps = {
  status: TrackingStatus | null;
  lastAgo: string | null;
  remainingDistanceMeters: number | null;
  offRouteMinutes: number | null;
  stoppedMinutes: number | null;
};

const statusDotClasses = {
  live: "bg-map-on-time",
  warning: "bg-map-at-risk",
  neutral: "bg-map-muted",
} as const;

/**
 * Tracking state for the map panel's legend chip: live, quiet or ended, with
 * the latest position's age.
 */
export function TrackingPill({
  status,
  lastAgo,
  remainingDistanceMeters,
  offRouteMinutes,
  stoppedMinutes,
}: TrackingPillProps) {
  if (!status) {
    return null;
  }

  return (
    <span
      className="inline-flex min-w-0 items-center gap-1.5"
      title={status.description}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.75 shrink-0 rounded-full",
          statusDotClasses[status.tone]
        )}
      />
      <span className="truncate">
        {/* A silent phone is said once: when the truck was last seen. */}
        {status.tone === "warning" && lastAgo ? (
          <b>Last seen {lastAgo}</b>
        ) : (
          <>
            <b>{status.label}</b>
            {lastAgo ? <span> · last seen {lastAgo}</span> : null}
          </>
        )}
        {remainingDistanceMeters === null ? null : (
          <span> · {formatMiles(remainingDistanceMeters)} to go</span>
        )}
        {offRouteMinutes ? (
          <span className="text-map-at-risk">
            {" "}
            · {offRouteText(offRouteMinutes).toLowerCase()}
          </span>
        ) : null}
        {stoppedMinutes ? (
          <span> · {stoppedText(stoppedMinutes).toLowerCase()}</span>
        ) : null}
      </span>
    </span>
  );
}

type HistoryProgressProps = {
  loadState: TrackingLoadState;
  pointCount: number;
  onRetry: () => void;
};

export function HistoryProgress({
  loadState,
  pointCount,
  onRetry,
}: HistoryProgressProps) {
  const countLabel = `${pointCount} ${pointCount === 1 ? "location" : "locations"}`;

  switch (loadState) {
    case "failed-initially": {
      // The error panel below explains the failure.
      return null;
    }

    case "refresh-failed": {
      return (
        <ProgressAlert actionLabel="Try again" onRetry={onRetry}>
          Refresh failed; showing the {countLabel} loaded earlier.
        </ProgressAlert>
      );
    }

    case "loading": {
      return (
        <output className="text-muted-foreground text-sm">
          Loading recorded locations…
        </output>
      );
    }

    default: {
      return (
        <output className="text-muted-foreground text-sm">{countLabel}</output>
      );
    }
  }
}

type ProgressAlertProps = {
  actionLabel: string;
  children: React.ReactNode;
  onRetry: () => void;
};

function ProgressAlert({ actionLabel, children, onRetry }: ProgressAlertProps) {
  return (
    <div
      className="text-destructive flex flex-wrap items-center gap-2 text-sm"
      role="alert"
    >
      <TriangleAlert aria-hidden="true" className="size-4" />
      {children}
      <Button onClick={onRetry} size="sm" variant="outline">
        {actionLabel}
      </Button>
    </div>
  );
}

export function MapPlaceholder() {
  return <Skeleton aria-label="Loading map" className="h-full min-h-64" />;
}

export function MapLoadFailure() {
  return (
    <p className="text-map-muted flex h-full items-center justify-center p-6 text-center text-sm">
      The map couldn&apos;t load. Refresh the page to try again.
    </p>
  );
}
