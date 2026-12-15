import { useQuery } from "@tanstack/react-query";

import { LiveIndicator } from "@/components/app/live-indicator";
import { Skeleton } from "@/components/ui/skeleton";

import { PublicTrackingDetails } from "./public-tracking-details";
import { PublicTrackingFrame } from "./public-tracking-frame";
import { PublicTrackingHero } from "./public-tracking-hero";
import { PublicTrackingJourney } from "./public-tracking-journey";
import { describeTrackingProgress } from "./public-tracking-progress";
import type {
  PublicTracking,
  TrackingProgress,
} from "./public-tracking-progress";
import { PublicTrackingUnavailable } from "./public-tracking-unavailable";
import {
  isLinkUnavailable,
  publicTrackingQueries,
} from "./public-tracking.queries";

type PublicTrackingPageProps = { token: string };

/** A shared shipment's live status for someone without an account. */
export function PublicTrackingPage({ token }: PublicTrackingPageProps) {
  const tracking = useQuery(publicTrackingQueries.get(token));

  if (isLinkUnavailable(tracking.error)) {
    return <PublicTrackingUnavailable />;
  }

  if (!tracking.data) {
    return (
      <PublicTrackingFrame organizationName={null}>
        {tracking.isError ? (
          <p className="py-10 text-center text-sm" role="alert">
            Tracking could not be loaded. Please reload the page in a moment.
          </p>
        ) : (
          <Skeleton className="h-84" />
        )}
      </PublicTrackingFrame>
    );
  }

  const progress = describeTrackingProgress(tracking.data);

  return (
    <PublicTrackingFrame
      organizationName={tracking.data.organizationName}
      status={<LiveStatus progress={progress} tracking={tracking.data} />}
    >
      {tracking.isError ? (
        <p className="text-destructive-text text-sm" role="alert">
          Couldn&apos;t refresh just now; showing the last known status.
        </p>
      ) : null}
      <PublicTrackingHero progress={progress} tracking={tracking.data} />
      <div className="grid items-start gap-4.5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <PublicTrackingJourney progress={progress} tracking={tracking.data} />
        <PublicTrackingDetails
          contact={tracking.data.contact}
          organizationName={tracking.data.organizationName}
          reference={tracking.data.reference}
        />
      </div>
    </PublicTrackingFrame>
  );
}

type LiveStatusProps = {
  tracking: PublicTracking;
  progress: TrackingProgress;
};

/** A position older than this is not "live", and the page says nothing instead. */
const LIVE_WITHIN_SECONDS = 15 * 60;

/** "Live" while a moving truck shares its position; the time is on hover. */
function LiveStatus({ tracking, progress }: LiveStatusProps) {
  const { position, generatedAt, stops } = tracking;

  if (
    !position ||
    position.ageSeconds > LIVE_WITHIN_SECONDS ||
    !(
      progress.phase === "awaiting-pickup" ||
      progress.phase === "on-the-way" ||
      progress.phase === "late" ||
      progress.phase === "at-stop"
    )
  ) {
    return null;
  }

  const updatedAt = new Date(
    Date.parse(generatedAt) - position.ageSeconds * 1000
  ).toISOString();

  const zoneStop =
    progress.phase === "at-stop" ? progress.stop : progress.nextStop;

  return (
    <LiveIndicator
      timeZone={zoneStop?.timeZone ?? stops.at(-1)?.timeZone ?? "UTC"}
      updatedAt={updatedAt}
    />
  );
}
