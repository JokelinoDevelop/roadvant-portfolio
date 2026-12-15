import { useMemo } from "react";

import { arrivalAreaFeature } from "@/components/map/arrival-area-geojson";

import type { DeliveryDetail } from "../deliveries.types";
import { getStopDisplayName } from "../stops/stop-format";
import {
  lastRecordedPoint,
  placedStops,
  trackingMapBounds,
} from "./tracking-map-geometry";
import { segmentTrackingPaths } from "./tracking-paths";
import type { TrackingPoint } from "./tracking-paths";
import type { TrackingSession } from "./tracking-session-list";
import { stopVisitDetails } from "./trip-stats/trip-stats-format";
import type { TripStopVisit } from "./trip-stats/trip-stats-format";

const stopStateLabels = {
  done: "departed",
  current: "next",
  upcoming: "upcoming",
} as const;

type TrackingMapLayersInput = {
  delivery: DeliveryDetail;
  sessions: TrackingSession[];
  points: TrackingPoint[];
  selectedSessionId: string | null;
  colorOf: (sessionId: string) => string;
  /** Visit facts from the trip summary, once loaded. */
  stopVisits: TripStopVisit[] | undefined;
};

/**
 * Everything the tracking map draws, derived from the loaded history. Stop
 * markers are derived apart from the samples so a live refresh that only adds
 * points does not recreate them (closing an open popup).
 */
export function useTrackingMapLayers({
  delivery,
  sessions,
  points,
  selectedSessionId,
  colorOf,
  stopVisits,
}: TrackingMapLayersInput) {
  const placed = useMemo(() => placedStops(delivery.stops), [delivery.stops]);

  const stops = useMemo(() => {
    const visitByStop = new Map(
      stopVisits?.map((visit) => [visit.stopId, visit])
    );

    return placed.map(({ stop, number, state, position }) => {
      const visit = visitByStop.get(stop.id);

      return {
        id: stop.id,
        number,
        state,
        label: `Stop ${number}, ${stop.type === "pickup" ? "pickup" : "drop-off"}: ${getStopDisplayName(stop, number)} (${stopStateLabels[state]})`,
        details: visit ? stopVisitDetails(visit, stop) : [],
        longitude: position[0],
        latitude: position[1],
      };
    });
  }, [placed, stopVisits]);

  const history = useMemo(() => {
    const driverBySession = new Map(
      sessions.map((session) => [session.id, session.driver.id])
    );

    const paths = segmentTrackingPaths(
      points.map((point) => ({
        ...point,
        driverId: driverBySession.get(point.sessionId) ?? "unknown",
      }))
    ).map((path) => ({
      coordinates: path.coordinates,
      color: colorOf(path.sessionId),
    }));

    const mapPoints = points.map((point) => ({
      id: point.id,
      longitude: point.longitude,
      latitude: point.latitude,
      color: colorOf(point.sessionId),
    }));

    // The delivery's latest position needs its full history; a session filter
    // would present an older session's last sample as the latest.
    const lastPoint =
      selectedSessionId === null ? lastRecordedPoint(points) : null;

    return {
      paths,
      points: mapPoints,
      lastPoint,
      bounds: trackingMapBounds(placed, paths, lastPoint),
    };
  }, [colorOf, placed, points, selectedSessionId, sessions]);

  // Drawn around each placed stop; the containment decision is the API's.
  const areas = useMemo(
    () =>
      placed.map(({ stop, position }) =>
        arrivalAreaFeature(stop.arrivalArea, position, { stopId: stop.id })
      ),
    [placed]
  );

  return { ...history, stops, areas };
}
