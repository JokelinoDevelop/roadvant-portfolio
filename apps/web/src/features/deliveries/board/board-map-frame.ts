import type { MapLibreMap } from "maplibre-gl";
import { LngLatBounds } from "maplibre-gl";

import { boundsOf } from "../tracking/tracking-map-geometry";
import type { BoardTruck, BoardStop } from "./board-map.types";
import type { BoardRoute } from "./board-route";

/** The narrowest stretch of map worth framing a route into beside a card. */
const MIN_FRAME_WIDTH_PX = 280;

/**
 * Fits the map to the trucks, or to the planned stops when no truck reports;
 * false when there is nothing to frame yet.
 */
export function fitPoints(
  map: MapLibreMap,
  { trucks, stops }: { trucks: BoardTruck[]; stops: BoardStop[] }
) {
  const points = trucks.length > 0 ? trucks : stops;

  const bounds = boundsOf(
    points.map((point) => [point.longitude, point.latitude])
  );

  if (!bounds) {
    return false;
  }

  const [west, south, east, north] = bounds;

  map.fitBounds(
    [
      [west, south],
      [east, north],
    ],
    // Extra room at the top keeps markers clear of the legend card.
    {
      duration: 0,
      maxZoom: 7,
      padding: { bottom: 48, left: 48, right: 48, top: 112 },
    }
  );

  return true;
}

/**
 * Frames the selected load's stops, with room for the legend on top and,
 * when the map is wide enough, beside a card covering its left edge.
 */
export function fitRoute(
  map: MapLibreMap,
  route: BoardRoute,
  coveredLeftPx: number,
  durationMs: number
) {
  const uncoveredWidth = map.getContainer().clientWidth - coveredLeftPx;
  const left = 48 + (uncoveredWidth >= MIN_FRAME_WIDTH_PX ? coveredLeftPx : 0);
  const bounds = new LngLatBounds();

  for (const stop of route.stops) {
    bounds.extend(stop);
  }

  map.fitBounds(bounds, {
    duration: durationMs,
    maxZoom: 7,
    padding: { bottom: 48, left, right: 48, top: 112 },
  });
}
