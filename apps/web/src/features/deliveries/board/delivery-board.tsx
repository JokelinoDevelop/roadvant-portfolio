import { useQuery } from "@tanstack/react-query";
import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense, useMemo } from "react";
import { ErrorBoundary } from "react-error-boundary";

import type { MapZone } from "@/components/map/zone-layers";
import { DataTableError } from "@/components/table/data-table-error";
import { useNow } from "@/hooks/use-now";
import { useResolvedTheme } from "@/lib/theme/use-resolved-theme";

import { deliveriesQueries } from "../deliveries.queries";
import type { LivePositionsSearch } from "../shared/delivery-list-search";
import type { BoardStop, BoardTruck } from "./board-map.types";
import type { BoardRoute } from "./board-route";

/** A position older than this is drawn as quiet, as in the list. */
const QUIET_AFTER_MS = 15 * 60_000;

// MapLibre needs WebGL, workers and `window`: browser only, out of the server
// bundle and the initial chunk.
const DeliveryBoardMap = lazy(() => import("./delivery-board-map.client"));

type DeliveryBoardProps = {
  organizationId: string;
  search: LivePositionsSearch;
  highlightedId: string | null;
  selectedId: string | null;
  /** The selected load's stops, drawn as a line in its time state. */
  route?: BoardRoute | null;
  /** Width a card floating over the map's left edge covers. */
  coveredLeftPx?: number;
  onSelect: (deliveryId: string) => void;
  /** Trucks too close to tell apart at any zoom, chosen as one pin. */
  onSelectGroup: (deliveryIds: string[]) => void;
  onHover: (deliveryId: string | null) => void;
  /** The company's zones, drawn under the trucks while `showZones`. */
  zones: readonly MapZone[];
  showZones: boolean;
};

/**
 * The map inside the board's panel: every tracked truck the list's view
 * selects. When none reports a position, the loads' planned stops frame the
 * map, so it always shows where this view's freight is going. The panel
 * around it draws the legend and the layer switch.
 */
export function DeliveryBoard({
  organizationId,
  search,
  highlightedId,
  selectedId,
  route = null,
  coveredLeftPx = 0,
  onSelect,
  onSelectGroup,
  onHover,
  zones,
  showZones,
}: DeliveryBoardProps) {
  const { data, error, isError, isPending, refetch } = useQuery(
    deliveriesQueries.livePositions(organizationId, search)
  );

  const theme = useResolvedTheme();

  const now = useNow(60_000);

  const trucks = useMemo<BoardTruck[]>(
    () =>
      (data?.data ?? []).map((position) => ({
        deliveryId: position.deliveryId,
        latitude: position.latitude,
        live:
          now !== null &&
          now - Date.parse(position.capturedAt) <= QUIET_AFTER_MS,
        loadNumber: position.loadNumber,
        longitude: position.longitude,
        stoppedMinutes: position.stoppedMinutes,
      })),
    [data, now]
  );

  // Trucks say where the loads are; planned stops stand in only without them.
  const stops = useMemo<BoardStop[]>(
    () => (trucks.length > 0 ? [] : (data?.plannedStops ?? [])),
    [data, trucks.length]
  );

  if (isError && !data) {
    return (
      <div className="p-4">
        <DataTableError
          description="Check your connection and try loading positions again."
          error={error}
          onRetry={() => {
            void refetch();
          }}
          title="Couldn't load the map"
        />
      </div>
    );
  }

  return (
    <div className="bg-map relative h-full min-h-0">
      {isPending ? (
        <MapLoading />
      ) : (
        <ClientOnly fallback={<MapLoading />}>
          <ErrorBoundary
            fallback={
              <BoardMessage>
                The map couldn&apos;t load. Refresh the page to try again.
              </BoardMessage>
            }
          >
            <Suspense fallback={<MapLoading />}>
              <DeliveryBoardMap
                key={theme}
                highlightedId={highlightedId}
                onHover={onHover}
                onSelect={onSelect}
                onSelectGroup={onSelectGroup}
                coveredLeftPx={coveredLeftPx}
                route={route}
                selectedId={selectedId}
                showZones={showZones}
                stops={stops}
                trucks={trucks}
                zones={zones}
              />
            </Suspense>
          </ErrorBoundary>
        </ClientOnly>
      )}
    </div>
  );
}

function BoardMessage({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-map-muted flex h-full items-center justify-center p-6 text-center">
      {children}
    </p>
  );
}

function MapLoading() {
  return (
    <output
      aria-label="Loading map"
      className="bg-map block size-full animate-pulse"
    />
  );
}
