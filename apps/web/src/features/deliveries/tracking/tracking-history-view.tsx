import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Info, Play, RotateCcw, X } from "lucide-react";
import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { ErrorBoundary } from "react-error-boundary";

import {
  MapPanel,
  MapPanelButton,
  MapPanelLayers,
} from "@/components/app/map-panel";
import { DataTableError } from "@/components/table/data-table-error";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { useMapZones } from "@/features/zones/use-map-zones";
import { useNow } from "@/hooks/use-now";
import { useResolvedTheme } from "@/lib/theme/use-resolved-theme";

import type { DeliveryDetail } from "../deliveries.types";
import { stoppedText } from "../shared/stopped-label";
import {
  getStopDisplayName,
  sortAndNumberStopsByPosition,
} from "../stops/stop-format";
import { ReplayScrubber } from "./replay/replay-scrubber";
import { buildReplayTimeline } from "./replay/replay-timeline";
import { useReplayClock } from "./replay/use-replay-clock";
import { useReplaySeek } from "./replay/use-replay-seek";
import {
  HistoryProgress,
  MapLoadFailure,
  MapPlaceholder,
  TrackingPill,
} from "./tracking-history-status";
import { formatAgo, trackingStatus } from "./tracking-map-geometry";
import type { TrackingPoint } from "./tracking-paths";
import { TrackingPointDetails } from "./tracking-point-details";
import { sessionColor } from "./tracking-session-colors";
import type { TrackingSession } from "./tracking-session-list";
import { trackingQueries } from "./tracking.queries";
import { useTrackingMapLayers } from "./use-tracking-map-layers";
import { useTrackingPoints } from "./use-tracking-points";

const AGE_REFRESH_MS = 30 * 1000;

// MapLibre needs WebGL, workers and `window`. This view renders only in the
// browser (the card wraps it in ClientOnly); lazy loading keeps MapLibre out
// of the server bundle and the initial chunk.
const DeliveryTrackingMap = lazy(
  () => import("./delivery-tracking-map.client")
);

// As tall as the box the page gives it.
const MAP_HEIGHT = "h-full min-h-0 flex-1";

const layerOptions = [
  { value: "route", label: "Route" },
  { value: "zones", label: "Zones" },
] as const;

type TrackingHistoryViewProps = {
  delivery: DeliveryDetail;
  organizationId: string;
  sessions: TrackingSession[];
  /** One driver's tracking alone, picked on the Activity tab; null for all. */
  selectedSessionId: string | null;
  onSelectSession: (sessionId: string | null) => void;
  onRefreshSessions: () => void;
};

export function TrackingHistoryView(props: TrackingHistoryViewProps) {
  const now = useNow(AGE_REFRESH_MS);

  // Rendered client-only (see DeliveryTrackingCard), so the clock is missing
  // only until the first client tick is read.
  return now === null ? (
    <MapPlaceholder />
  ) : (
    <TrackingHistoryContent {...props} now={now} />
  );
}

type TrackingHistoryContentProps = TrackingHistoryViewProps & { now: number };

function TrackingHistoryContent({
  delivery,
  organizationId,
  sessions,
  selectedSessionId,
  onSelectSession,
  onRefreshSessions,
  now,
}: TrackingHistoryContentProps) {
  const theme = useResolvedTheme();
  const isLive = delivery.status === "active";
  const mapZones = useMapZones(organizationId);
  const navigate = useNavigate({ from: "/deliveries/$id" });
  const { replayAt } = useSearch({ from: "/_protected/deliveries/$id" });

  const history = useTrackingPoints(
    organizationId,
    delivery.id,
    selectedSessionId,
    isLive
  );

  const summaryQuery = useQuery(
    trackingQueries.tripSummary(organizationId, delivery.id, isLive)
  );

  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);

  // The replay is opened from the map's footer, or by a link to a moment of
  // it (a stop's arrival), whenever such a link is followed.
  const [replayOpen, setReplayOpen] = useState(Boolean(replayAt));
  const [followedReplayAt, setFollowedReplayAt] = useState(replayAt);

  if (replayAt !== followedReplayAt) {
    setFollowedReplayAt(replayAt);

    if (replayAt) {
      setReplayOpen(true);
    }
  }

  const timeZone = useOrganizationTimeZone();

  const sessionIndexes = useMemo(
    () => new Map(sessions.map((session, index) => [session.id, index])),
    [sessions]
  );

  const colorOf = useCallback(
    (sessionId: string) => sessionColor(sessionIndexes.get(sessionId) ?? 0),
    [sessionIndexes]
  );

  const mapLayers = useTrackingMapLayers({
    delivery,
    sessions,
    points: history.points,
    selectedSessionId,
    colorOf,
    stopVisits: summaryQuery.data?.stops,
  });

  // Replays the points on screen: every session, or the selected one.
  const timeline = useMemo(
    () => buildReplayTimeline(history.points),
    [history.points]
  );

  const clock = useReplayClock(timeline);
  useReplaySeek(clock, timeline);

  const replay = useMemo(
    () =>
      replayOpen && timeline ? { clock, timeline, colorOf, timeZone } : null,
    [clock, colorOf, replayOpen, timeline, timeZone]
  );

  const closeReplay = () => {
    clock.pause();
    setReplayOpen(false);

    void navigate({
      resetScroll: false,
      search: (previous) => ({ ...previous, replayAt: undefined }),
    });
  };

  const { lastPoint } = mapLayers;

  const { lastAgo, lastPosition, stoppedMinutes } = useLastPosition(
    lastPoint,
    now,
    delivery.stoppedEnRoute
  );

  const status = trackingStatus(
    delivery.status,
    sessions,
    lastPoint?.capturedAt ?? null,
    now
  );

  const hasMapContent = mapLayers.stops.length > 0 || history.points.length > 0;

  const selectedPoint = history.points.find(
    (point) => point.id === selectedPointId
  );

  const refresh = () => {
    onRefreshSessions();
    history.refresh();
    void summaryQuery.refetch();
  };

  return (
    <>
      <RecordedLocationsError history={history} />
      {history.loadState === "refresh-failed" ? (
        <div className="pb-2">
          <HistoryProgress
            loadState={history.loadState}
            onRetry={() => {
              history.refresh();
            }}
            pointCount={history.points.length}
          />
        </div>
      ) : null}
      {hasMapContent ? (
        <MapPanel
          className={MAP_HEIGHT}
          controls={
            <MapPanelButton
              aria-label="Refresh location history"
              className="bg-map/85 hover:bg-map focus-visible:ring-ring"
              disabled={history.isFetching}
              onClick={refresh}
            >
              <RotateCcw aria-hidden="true" />
            </MapPanelButton>
          }
          footer={
            replay ? (
              <ReplayScrubber
                clock={clock}
                marks={stopMarks(delivery)}
                onClose={closeReplay}
                timeZone={timeZone}
                timeline={replay.timeline}
              />
            ) : (
              <>
                {timeline ? (
                  <button
                    className="text-map-foreground inline-flex items-center gap-1.5 rounded-sm font-medium outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 [&_svg]:size-3.5"
                    onClick={() => setReplayOpen(true)}
                    type="button"
                  >
                    <Play aria-hidden="true" />
                    Replay route
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2.5">
                  <MapPanelLayers
                    aria-label="Map layers"
                    onValueChange={(layer) =>
                      mapZones.handleVisibleChange(layer === "zones")
                    }
                    options={layerOptions}
                    value={mapZones.visible ? "zones" : "route"}
                  />
                  <MapKey />
                </div>
              </>
            )
          }
          legend={
            selectedSessionId === null ? (
              <TrackingPill
                lastAgo={lastAgo}
                offRouteMinutes={delivery.offRouteMinutes}
                stoppedMinutes={stoppedMinutes}
                remainingDistanceMeters={delivery.remainingDistanceMeters}
                status={status}
              />
            ) : (
              <OneSessionNote
                onShowAll={() => onSelectSession(null)}
                session={sessions.find(({ id }) => id === selectedSessionId)}
              />
            )
          }
          overlay={
            selectedPoint ? (
              <TrackingPointDetails
                onClose={() => setSelectedPointId(null)}
                point={selectedPoint}
                session={sessions.find(
                  ({ id }) => id === selectedPoint.sessionId
                )}
              />
            ) : undefined
          }
        >
          <ErrorBoundary fallback={<MapLoadFailure />}>
            <Suspense fallback={<MapPlaceholder />}>
              <DeliveryTrackingMap
                key={theme}
                bounds={mapLayers.bounds}
                fitKey={
                  history.loadState === "complete" ? "complete" : "partial"
                }
                lastPosition={lastPosition}
                onSelectPoint={setSelectedPointId}
                paths={mapLayers.paths}
                points={mapLayers.points}
                replay={replay}
                selectedPointId={selectedPointId}
                stops={mapLayers.stops}
                areas={mapLayers.areas}
                showZones={mapZones.visible}
                zones={mapZones.zones}
              />
            </Suspense>
          </ErrorBoundary>
        </MapPanel>
      ) : (
        <LiveMapEmpty loading={history.loadState === "loading"} />
      )}
    </>
  );
}

/** Each recorded arrival, as a tick on the replay's line. */
function stopMarks(delivery: DeliveryDetail) {
  return sortAndNumberStopsByPosition(delivery.stops).flatMap(
    ({ stop, number }) =>
      stop.arrivedAt
        ? [
            {
              label: `Arrived at ${getStopDisplayName(stop, number)}`,
              timeMs: Date.parse(stop.arrivedAt),
            },
          ]
        : []
  );
}

/** What the map's marks mean, behind one icon in its footer. */
function MapKey() {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            aria-label="About the map"
            className="inline-flex items-center rounded-sm outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
            type="button"
          />
        }
      >
        <Info aria-hidden="true" className="size-4" />
      </TooltipTrigger>
      <TooltipContent className="max-w-72">
        Numbered circles are the stops; the ringed one is next. Dots are
        locations the driver&apos;s phone saved, joined by a dashed line, and
        the solid line is what the replay has driven so far. Lines are straight
        between locations, not the road taken. Click a stop or a dot for its
        times.
      </TooltipContent>
    </Tooltip>
  );
}

type OneSessionNoteProps = {
  session: TrackingSession | undefined;
  onShowAll: () => void;
};

/** Says the map shows one driver's tracking alone, with the way back. */
function OneSessionNote({ session, onShowAll }: OneSessionNoteProps) {
  return (
    <>
      <b>{session ? `${session.driver.name}'s tracking only` : "One part"}</b>
      <button
        aria-label="Show the whole trip"
        className="inline-flex items-center gap-1 rounded-sm underline-offset-2 outline-none hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-white/60"
        onClick={onShowAll}
        type="button"
      >
        <X aria-hidden="true" className="size-3" />
        Whole trip
      </button>
    </>
  );
}

/** The live map before the load has anything to draw. */
function LiveMapEmpty({ loading }: { loading: boolean }) {
  return (
    <MapPanel
      className={MAP_HEIGHT}
      note={
        loading ? null : (
          <>
            <b>No route yet</b>
            It appears once the load has a stop with an address.
          </>
        )
      }
    >
      {loading ? <MapPlaceholder /> : null}
    </MapPanel>
  );
}

type RecordedLocationsErrorProps = {
  history: ReturnType<typeof useTrackingPoints>;
};

/** Shown when the first load of the recorded locations fails, with a retry. */
function RecordedLocationsError({ history }: RecordedLocationsErrorProps) {
  return history.loadState === "failed-initially" ? (
    <DataTableError
      description="Check your connection and try loading recorded locations again."
      error={history.error}
      onRetry={() => {
        history.refresh();
      }}
      title="Couldn't load recorded locations"
    />
  ) : null;
}

/** The latest saved sample as a map marker, labelled with its age and any stop en route. */
function useLastPosition(
  lastPoint: TrackingPoint | null,
  now: number,
  stoppedEnRoute: DeliveryDetail["stoppedEnRoute"]
) {
  const stoppedMinutes = stoppedEnRoute?.minutes ?? null;
  const lastAgo = lastPoint ? formatAgo(lastPoint.capturedAt, now) : null;

  // Memoized so the map marker is replaced only when what it shows changes.
  const lastPosition = useMemo(() => {
    if (!(lastPoint && lastAgo)) {
      return null;
    }

    const stopped = stoppedMinutes ? stoppedText(stoppedMinutes) : null;
    const updated = `Last recorded position, updated ${lastAgo}`;

    return {
      longitude: lastPoint.longitude,
      latitude: lastPoint.latitude,
      label: stopped ? `${stopped}. ${updated}` : updated,
      stoppedText: stopped,
    };
  }, [lastPoint, lastAgo, stoppedMinutes]);

  return { lastAgo, lastPosition, stoppedMinutes };
}
