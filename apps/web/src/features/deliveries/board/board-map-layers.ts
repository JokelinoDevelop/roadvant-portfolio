import type { FeatureCollection } from "geojson";
import type { MapLibreMap, GeoJSONSource } from "maplibre-gl";
import { z } from "zod";

import {
  DESTINATION_ANCHOR_OFFSET,
  markerImageId,
} from "@/components/map/map-markers";
import type { MapPanelColors } from "@/components/map/map-panel-basemap";

import type { BoardStop } from "./board-map.types";
import { curvedRouteLine } from "./board-route";
import type { BoardRoute } from "./board-route";

export const STOPS_SOURCE = "board-stops";

const STOPS_LAYER = "board-stops";

export const ROUTE_SOURCE = "board-route";

const ROUTE_GLOW_LAYER = "board-route-glow";
const ROUTE_LINE_LAYER = "board-route-line";
const ROUTE_STOPS_SOURCE = "board-route-stops";
const ROUTE_STOPS_LAYER = "board-route-stops";
const CLICK_TOLERANCE_PX = 6;
const deliveryIdSchema = z.string();

/** The delivery of the planned stop under the pointer. */
export function deliveryAt(map: MapLibreMap, point: { x: number; y: number }) {
  if (!map.getLayer(STOPS_LAYER)) {
    return null;
  }

  const layers = [STOPS_LAYER];

  const [feature] = map.queryRenderedFeatures(
    [
      [point.x - CLICK_TOLERANCE_PX, point.y - CLICK_TOLERANCE_PX],
      [point.x + CLICK_TOLERANCE_PX, point.y + CLICK_TOLERANCE_PX],
    ],
    { layers }
  );

  const id = deliveryIdSchema.safeParse(feature?.properties.id);

  return id.success ? id.data : null;
}

export function stopsData(stops: BoardStop[]): FeatureCollection {
  return {
    features: stops.map((stop) => ({
      geometry: {
        coordinates: [stop.longitude, stop.latitude],
        type: "Point",
      },
      properties: { id: stop.deliveryId, pickup: stop.type === "pickup" },
      type: "Feature",
    })),
    type: "FeatureCollection",
  };
}

function routeData(route: BoardRoute | null): FeatureCollection {
  if (!route || route.stops.length < 2) {
    return { features: [], type: "FeatureCollection" };
  }

  return {
    features: [
      {
        geometry: {
          coordinates: curvedRouteLine(route.stops),
          type: "LineString",
        },
        properties: {},
        type: "Feature",
      },
    ],
    type: "FeatureCollection",
  };
}

function routeStopsData(route: BoardRoute | null): FeatureCollection {
  return {
    features: (route?.stops ?? []).map((coordinates) => ({
      geometry: { coordinates, type: "Point" },
      properties: {},
      type: "Feature",
    })),
    type: "FeatureCollection",
  };
}

const routeColors = {
  "at-risk": "atRisk",
  late: "late",
  "on-time": "onTime",
} as const satisfies Record<BoardRoute["tone"], keyof MapPanelColors>;

function routeColor(colors: MapPanelColors, route: BoardRoute | null) {
  return route ? colors[routeColors[route.tone]] : colors.muted;
}

/**
 * The selected load's route: a soft wide glow under a 2px line in its time
 * state, with a small hollow mark at each stop, as on the boards.
 */
export function addRouteLayers(
  map: MapLibreMap,
  colors: MapPanelColors,
  route: BoardRoute | null
) {
  const color = routeColor(colors, route);

  map.addSource(ROUTE_SOURCE, { data: routeData(route), type: "geojson" });

  map.addSource(ROUTE_STOPS_SOURCE, {
    data: routeStopsData(route),
    type: "geojson",
  });

  map.addLayer({
    id: ROUTE_GLOW_LAYER,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": color, "line-opacity": 0.16, "line-width": 8 },
    source: ROUTE_SOURCE,
    type: "line",
  });

  map.addLayer({
    id: ROUTE_LINE_LAYER,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": color, "line-width": 2 },
    source: ROUTE_SOURCE,
    type: "line",
  });

  map.addLayer({
    id: ROUTE_STOPS_LAYER,
    paint: {
      "circle-color": colors.background,
      "circle-radius": 3.5,
      "circle-stroke-color": colors.label,
      "circle-stroke-width": 1.5,
    },
    source: ROUTE_STOPS_SOURCE,
    type: "circle",
  });
}

export function setRouteData(
  map: MapLibreMap,
  colors: MapPanelColors,
  route: BoardRoute | null
) {
  const color = routeColor(colors, route);

  map.getSource<GeoJSONSource>(ROUTE_SOURCE)?.setData(routeData(route));

  map
    .getSource<GeoJSONSource>(ROUTE_STOPS_SOURCE)
    ?.setData(routeStopsData(route));

  map.setPaintProperty(ROUTE_GLOW_LAYER, "line-color", color);
  map.setPaintProperty(ROUTE_LINE_LAYER, "line-color", color);
}

export function addStopLayer(map: MapLibreMap, stops: BoardStop[]) {
  map.addSource(STOPS_SOURCE, { data: stopsData(stops), type: "geojson" });

  // Pickups are origin rings anchored at their centre; drop-offs are
  // destination pins anchored at the needle tip.
  map.addLayer({
    id: STOPS_LAYER,
    layout: {
      "icon-allow-overlap": true,
      "icon-anchor": ["case", ["get", "pickup"], "center", "bottom"],
      "icon-ignore-placement": true,
      "icon-image": [
        "case",
        ["get", "pickup"],
        markerImageId("origin"),
        markerImageId("destination"),
      ],
      "icon-offset": [
        "case",
        ["get", "pickup"],
        ["literal", [0, 0]],
        ["literal", DESTINATION_ANCHOR_OFFSET],
      ],
    },
    source: STOPS_SOURCE,
    type: "symbol",
  });
}
