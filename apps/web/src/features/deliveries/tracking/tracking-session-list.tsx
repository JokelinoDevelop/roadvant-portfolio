import type { TrackingSessionsResponseDtoOutput } from "@roadvant/api-client";

import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { formatShortDateTimeInZone } from "@/lib/date-formatting";

import { sessionColor } from "./tracking-session-colors";
import { tripSection, tripSectionHeading } from "./trip-section";

export type TrackingSession = TrackingSessionsResponseDtoOutput["data"][number];

const endReasonLabels: Record<
  NonNullable<TrackingSession["endReason"]>,
  string
> = {
  driver_stop: "stopped by the driver",
  completed: "load completed",
  driver_cancellation: "driver cancelled",
  broker_action: "ended by the office",
  startup_failure: "tracking could not start",
  authentication_loss: "driver signed out",
  permission_loss: "location turned off on the phone",
  collection_failure: "tracking stopped on the phone",
  device_recovery: "continued on another phone",
};

type TrackingSessionListProps = {
  sessions: TrackingSession[];
  /** Opens the Overview's map on one driver's tracking alone. */
  onShowOnMap: (sessionId: string) => void;
};

/**
 * Whose phone tracked the load, and when: each time tracking started, until
 * it ended and why. With more than one, each can be seen alone on the map.
 */
export function TrackingSessionList({
  sessions,
  onShowOnMap,
}: TrackingSessionListProps) {
  const timeZone = useOrganizationTimeZone();
  const several = sessions.length > 1;

  return (
    <section aria-labelledby="tracked-by-heading" className={tripSection}>
      <h3 className={tripSectionHeading} id="tracked-by-heading">
        Tracked by
      </h3>
      <ul className="grid gap-3 text-sm">
        {sessions.map((session, index) => (
          <li
            className="flex items-start justify-between gap-x-4"
            key={session.id}
          >
            <div className="grid min-w-0 gap-0.5">
              <span className="flex items-center gap-2 font-medium">
                {/* The colour is the driver's line on the map: only told apart with several. */}
                {several ? (
                  <svg
                    aria-hidden="true"
                    className="size-2.5 shrink-0"
                    viewBox="0 0 10 10"
                  >
                    <circle cx="5" cy="5" fill={sessionColor(index)} r="5" />
                  </svg>
                ) : null}
                <span className="truncate">{session.driver.name}</span>
              </span>
              <span className="text-muted-foreground text-xs">
                {session.endedAt && session.endReason
                  ? `${formatShortDateTimeInZone(session.startedAt, timeZone)} – ${formatShortDateTimeInZone(session.endedAt, timeZone)} · ${endReasonLabels[session.endReason]}`
                  : `Since ${formatShortDateTimeInZone(session.startedAt, timeZone)} · still tracking`}
              </span>
            </div>
            {several ? (
              <button
                aria-label={`Show ${session.driver.name}'s tracking on the map, part ${index + 1}`}
                className="text-primary-text text-control focus-visible:ring-ring/40 shrink-0 rounded-sm font-medium outline-none hover:underline focus-visible:ring-2"
                onClick={() => onShowOnMap(session.id)}
                type="button"
              >
                Show on map
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
