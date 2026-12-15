import { ClientOnly } from "@tanstack/react-router";
import { Suspense, lazy } from "react";
import { ErrorBoundary } from "react-error-boundary";

import { MapHero, MapHeroMeta, MapHeroTitle } from "@/components/app/map-hero";
import { StatusBadge } from "@/components/app/status-badge";
import type { StatusTone } from "@/components/app/status-badge";

import { formatStopPlace } from "./public-tracking-format";
import { PublicTrackingHeroCard } from "./public-tracking-hero-card";
import type { PublicTrackingMapTone } from "./public-tracking-map.client";
import { describeTrackingStage } from "./public-tracking-progress";
import type {
  PublicTracking,
  TrackingProgress,
} from "./public-tracking-progress";
import {
  publicStatusLabels,
  trackingStageLabels,
} from "./public-tracking-status";

// MapLibre needs the browser, so the chunk loads only after hydration.
const PublicTrackingMap = lazy(() => import("./public-tracking-map.client"));

type PublicTrackingHeroProps = {
  tracking: PublicTracking;
  progress: TrackingProgress;
};

/** The route over the map, with the card that says where things stand. */
export function PublicTrackingHero({
  tracking,
  progress,
}: PublicTrackingHeroProps) {
  const { stops, position, routeLine } = tracking;
  const origin = stops.find((stop) => stop.type === "pickup");
  const destination = stops.findLast((stop) => stop.type === "dropoff");
  const timeBadge = describeTimeBadge(progress);
  const stageLabel = describeStageLabel(progress);
  // The API sends a route line only when at least two stops are located; with
  // no line and no position there is nothing to frame, so no map at all
  // rather than an empty view of the world.
  const hasLocatedPoints = routeLine.length > 0 || position !== null;

  return (
    <MapHero
      aria-label="Where your shipment is"
      card={<PublicTrackingHeroCard progress={progress} tracking={tracking} />}
      map={
        hasLocatedPoints ? (
          <ClientOnly fallback={null}>
            <ErrorBoundary fallback={null}>
              <Suspense fallback={null}>
                <PublicTrackingMap
                  position={position}
                  routeLine={routeLine}
                  tone={mapTone(progress)}
                />
              </Suspense>
            </ErrorBoundary>
          </ClientOnly>
        ) : null
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        {timeBadge ? (
          <StatusBadge tone={timeBadge.tone}>{timeBadge.label}</StatusBadge>
        ) : null}
        {stageLabel ? <MapHeroMeta>{stageLabel}</MapHeroMeta> : null}
      </div>
      <MapHeroTitle>
        {origin && destination ? (
          <>
            {formatStopPlace(origin)}
            <span aria-hidden="true" data-slot="arrow">
              {" → "}
            </span>
            <span className="sr-only"> to </span>
            {formatStopPlace(destination)}
          </>
        ) : (
          "Your shipment"
        )}
      </MapHeroTitle>
    </MapHero>
  );
}

/**
 * The stage beside the badge, the same one the journey and the card show.
 * A delivered load has its badge instead.
 */
function describeStageLabel(progress: TrackingProgress): string | null {
  if (progress.phase === "planned") {
    return publicStatusLabels[progress.status];
  }

  const stage = describeTrackingStage(progress);

  return stage && stage !== "delivered" ? trackingStageLabels[stage] : null;
}

type TimeBadge = { tone: StatusTone; label: string };

/**
 * Only states the data can back: a missed or met window. With no arrival
 * estimate on the public link, a load still inside its window gets no
 * "On time" claim.
 */
function describeTimeBadge(progress: TrackingProgress): TimeBadge | null {
  switch (progress.phase) {
    case "late": {
      return progress.leg === "to-pickup"
        ? { label: "Pickup late", tone: "late" }
        : { label: "Running late", tone: "late" };
    }

    case "at-stop": {
      return progress.arrivedLate
        ? { label: "Arrived late", tone: "late" }
        : null;
    }

    case "delivered": {
      if (progress.arrivedLate === null) {
        return { label: "Delivered", tone: "neutral" };
      }

      return progress.arrivedLate
        ? { label: "Delivered late", tone: "late" }
        : { label: "Delivered on time", tone: "on-time" };
    }

    case "cancelled": {
      return { label: "Cancelled", tone: "neutral" };
    }

    default: {
      return null;
    }
  }
}

function mapTone(progress: TrackingProgress): PublicTrackingMapTone {
  switch (progress.phase) {
    case "late": {
      return "late";
    }

    case "at-stop": {
      return progress.arrivedLate ? "late" : "on-time";
    }

    case "delivered": {
      if (progress.arrivedLate === null) {
        return "neutral";
      }

      return progress.arrivedLate ? "late" : "on-time";
    }

    // Running with no window missed yet.
    case "awaiting-pickup":
    case "on-the-way": {
      return "on-time";
    }

    default: {
      return "neutral";
    }
  }
}
