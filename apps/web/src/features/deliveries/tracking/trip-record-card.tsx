import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { SectionCard, SectionCardNote } from "@/components/app/section-card";

import type { DeliveryDetail } from "../deliveries.types";
import { StopVisitsList } from "./stop-visits-list";
import { TrackingSessionList } from "./tracking-session-list";
import { trackingQueries } from "./tracking.queries";
import { TripStatsPanel } from "./trip-stats/trip-stats-panel";

type TripRecordCardProps = {
  delivery: DeliveryDetail;
  organizationId: string;
};

/**
 * The trip in figures, beside what happened on the load: how far and how
 * long the truck drove, how long it stood at each stop, and whose phone
 * tracked it. The route itself replays on the Overview's map, where picking
 * a driver here shows their part alone.
 */
export function TripRecordCard({
  delivery,
  organizationId,
}: TripRecordCardProps) {
  const isLive = delivery.status === "active";
  const navigate = useNavigate({ from: "/deliveries/$id" });

  const summaryQuery = useQuery(
    trackingQueries.tripSummary(organizationId, delivery.id, isLive)
  );

  const visitsQuery = useQuery(
    trackingQueries.stopVisits(organizationId, delivery.id, isLive)
  );

  const { data: sessions } = useQuery(
    trackingQueries.sessions(organizationId, delivery.id, isLive)
  );

  return (
    <SectionCard
      action={
        summaryQuery.data?.inProgress ? (
          <SectionCardNote>Still on the road</SectionCardNote>
        ) : null
      }
      aria-label="Trip"
      title="Trip"
    >
      <TripStatsPanel summaryQuery={summaryQuery} />
      <StopVisitsList delivery={delivery} visitsQuery={visitsQuery} />
      {sessions && sessions.data.length > 0 ? (
        <TrackingSessionList
          onShowOnMap={(sessionId) => {
            void navigate({
              search: (previous) => ({
                ...previous,
                replayAt: undefined,
                tab: "overview",
                trackingSession: sessionId,
              }),
            });
          }}
          sessions={sessions.data}
        />
      ) : null}
    </SectionCard>
  );
}
