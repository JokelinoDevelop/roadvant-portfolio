import { useQuery } from "@tanstack/react-query";
import { ClientOnly, useNavigate, useSearch } from "@tanstack/react-router";

import { DataTableError } from "@/components/table/data-table-error";
import { Skeleton } from "@/components/ui/skeleton";

import type { DeliveryDetail } from "../deliveries.types";
import { TrackingHistoryView } from "./tracking-history-view";
import { trackingQueries } from "./tracking.queries";

type DeliveryTrackingCardProps = {
  delivery: DeliveryDetail;
  organizationId: string;
};

/**
 * Where the delivery stands on a map: its stops in plan order, the recorded
 * path and the last saved position, as tall as the space it is given. The
 * route replays in place from its footer. Refreshes every minute while the delivery
 * is active and the tab is visible; a saved position is never presented as live.
 */
export function DeliveryTrackingCard({
  delivery,
  organizationId,
}: DeliveryTrackingCardProps) {
  const deliveryId = delivery.id;
  const isLive = delivery.status === "active";
  const { trackingSession } = useSearch({ from: "/_protected/deliveries/$id" });
  const navigate = useNavigate({ from: "/deliveries/$id" });

  const sessionsQuery = useQuery(
    trackingQueries.sessions(organizationId, deliveryId, isLive)
  );

  const sessions = sessionsQuery.data?.data;
  const sessionsUnavailable = !sessions && sessionsQuery.isError;

  // An unknown session in the URL falls back to the whole trip.
  const selectedSessionId =
    sessions?.find((session) => session.id === trackingSession)?.id ?? null;

  const selectSession = (sessionId: string | null) =>
    navigate({
      search: (previous) => ({
        ...previous,
        trackingSession: sessionId ?? undefined,
      }),
      resetScroll: false,
    });

  return (
    // `id` is the target of links that open the replay at a moment.
    <section
      aria-label="Tracking"
      className="flex h-full min-h-0 scroll-mt-4 flex-col"
      id="tracking"
    >
      {sessionsQuery.isPending ? (
        <Skeleton aria-label="Loading location history" className="h-full" />
      ) : null}

      {sessionsUnavailable ? (
        <DataTableError
          description="Check your connection and try loading location history again."
          error={sessionsQuery.error}
          onRetry={() => {
            sessionsQuery.refetch();
          }}
          title="Couldn't load location history"
        />
      ) : null}

      {sessions && sessionsQuery.isError ? (
        <p className="text-destructive mb-3 text-sm" role="alert">
          Couldn&apos;t refresh the session list; showing the sessions loaded
          earlier.
        </p>
      ) : null}

      {sessions ? (
        // Points load progressively in the browser only: a points query
        // started during SSR would hydrate as a fetch that never settles.
        <ClientOnly
          fallback={
            <Skeleton
              aria-label="Loading location history"
              className="h-full"
            />
          }
        >
          <TrackingHistoryView
            delivery={delivery}
            key={selectedSessionId ?? "all"}
            onRefreshSessions={() => sessionsQuery.refetch()}
            onSelectSession={selectSession}
            organizationId={organizationId}
            selectedSessionId={selectedSessionId}
            sessions={sessions}
          />
        </ClientOnly>
      ) : null}
    </section>
  );
}
