// Browser-only helpers for the MapLibre tracking map.
import type { Feature, FeatureCollection, Polygon } from "geojson";
import { Marker, Popup } from "maplibre-gl";
import type { FilterSpecification, MapLibreMap } from "maplibre-gl";

import { markerElement } from "@/components/map/map-markers";
import type { MapPalette, MapTheme } from "@/components/map/map-theme";

export const POINTS_SOURCE = "tracking-points";

export const PATHS_SOURCE = "tracking-paths";

export const POINTS_LAYER = "tracking-points";

export const SELECTED_LAYER = "tracking-selected-point";

export const AREAS_SOURCE = "tracking-arrival-areas";

/** A stop's arrival area, drawn under the samples. */
export type TrackingMapArea = Feature<Polygon>;

export type TrackingMapPoint = {
  id: string;
  longitude: number;
  latitude: number;
  color: string;
};

export type TrackingMapPath = {
  coordinates: [number, number][];
  color: string;
};

export type TrackingMapStop = {
  id: string;
  number: number;
  label: string;
  /** Visit facts shown when the marker is clicked (arrival, departure, dwell). */
  details: string[];
  state: "done" | "current" | "upcoming";
  longitude: number;
  latitude: number;
};

/** The last saved sample, labelled with its age; never a live position. */
export type TrackingMapLastPosition = {
  longitude: number;
  latitude: number;
  label: string;
  /** "Stopped 40 min" while the truck is stopped away from its stops; null otherwise. */
  stoppedText: string | null;
};

export type TrackingMapBounds = [
  west: number,
  south: number,
  east: number,
  north: number,
];

const STOP_MARKER_CLASSES: Record<TrackingMapStop["state"], string> = {
  done: "bg-muted text-muted-foreground border-border",
  current: "bg-background text-info border-info ring-3 ring-info/20",
  upcoming: "bg-background text-foreground border-foreground",
};

export function pointsData(points: TrackingMapPoint[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: points.map((point) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [point.longitude, point.latitude],
      },
      properties: { id: point.id, color: point.color },
    })),
  };
}

export function pathsData(paths: TrackingMapPath[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: paths.map((path) => ({
      type: "Feature",
      geometry: { type: "LineString", coordinates: path.coordinates },
      properties: { color: path.color },
    })),
  };
}

export function selectedFilter(
  selectedPointId: string | null
): FilterSpecification {
  return ["==", ["get", "id"], selectedPointId ?? ""];
}

export function fitToBounds(map: MapLibreMap, bounds: TrackingMapBounds) {
  const [west, south, east, north] = bounds;

  map.fitBounds(
    [
      [west, south],
      [east, north],
    ],
    { padding: 48, maxZoom: 15, duration: 0 }
  );
}

function stopPopupContent(stop: TrackingMapStop) {
  const content = document.createElement("div");
  content.className = "space-y-0.5 text-xs text-neutral-900";

  for (const [index, line] of [stop.label, ...stop.details].entries()) {
    const row = document.createElement("p");
    row.textContent = line;

    if (index === 0) {
      row.className = "font-semibold";
    }

    content.append(row);
  }

  return content;
}

/** A numbered stop marker; clicking it shows the visit's arrival, departure and dwell. */
export function stopMarker(stop: TrackingMapStop) {
  const element = document.createElement("button");
  element.type = "button";
  element.className = `flex size-7 cursor-pointer items-center justify-center rounded-full border-2 text-xs font-semibold shadow-sm tabular-nums ${STOP_MARKER_CLASSES[stop.state]}`;
  element.textContent = String(stop.number);
  element.title = stop.label;
  element.setAttribute("aria-label", [stop.label, ...stop.details].join(". "));

  return new Marker({ element })
    .setLngLat([stop.longitude, stop.latitude])
    .setPopup(
      new Popup({ closeButton: false, offset: 18 }).setDOMContent(
        stopPopupContent(stop)
      )
    );
}

/**
 * The brand truck at the last saved sample; no live badge, it is history.
 * A truck stopped away from its stops carries a tag saying how long.
 */
export function lastPositionElement(
  position: TrackingMapLastPosition,
  theme: MapTheme
) {
  const truck = markerElement("truck", theme, position.label);

  if (!position.stoppedText) {
    return truck;
  }

  const element = document.createElement("div");
  element.className = "relative";

  const tag = document.createElement("span");

  tag.className =
    "bg-background text-foreground pointer-events-none absolute top-1/2 left-full ml-1 -translate-y-1/2 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap shadow-md";

  tag.textContent = position.stoppedText;
  tag.setAttribute("aria-hidden", "true");

  element.append(truck, tag);

  return element;
}

type HistoryLayerData = {
  points: TrackingMapPoint[];
  paths: TrackingMapPath[];
  areas: TrackingMapArea[];
  selectedPointId: string | null;
};

export function areasData(areas: TrackingMapArea[]): FeatureCollection {
  return { type: "FeatureCollection", features: areas };
}

export function addHistoryLayers(
  map: MapLibreMap,
  { points, paths, areas, selectedPointId }: HistoryLayerData,
  palette: MapPalette
) {
  map.addSource(AREAS_SOURCE, { type: "geojson", data: areasData(areas) });

  map.addLayer({
    id: `${AREAS_SOURCE}-fill`,
    type: "fill",
    source: AREAS_SOURCE,
    paint: { "fill-color": palette.ink, "fill-opacity": 0.08 },
  });

  map.addLayer({
    id: `${AREAS_SOURCE}-line`,
    type: "line",
    source: AREAS_SOURCE,
    paint: {
      "line-color": palette.ink,
      "line-opacity": 0.5,
      "line-width": 1,
    },
  });

  map.addSource(PATHS_SOURCE, { type: "geojson", data: pathsData(paths) });
  map.addSource(POINTS_SOURCE, { type: "geojson", data: pointsData(points) });

  map.addLayer({
    id: PATHS_SOURCE,
    type: "line",
    source: PATHS_SOURCE,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": ["get", "color"],
      "line-width": 2.5,
      "line-opacity": 0.75,
      // Dashed: an approximate connection between samples, not a road.
      "line-dasharray": [2, 1.5],
    },
  });

  map.addLayer({
    id: POINTS_LAYER,
    type: "circle",
    source: POINTS_SOURCE,
    paint: {
      "circle-color": ["get", "color"],
      // Small, outline-free dots when zoomed out keep dense minute-by-minute
      // samples readable; outlines separate individual dots up close.
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 6, 2.5, 14, 5],
      "circle-stroke-color": palette.surface,
      "circle-stroke-width": [
        "interpolate",
        ["linear"],
        ["zoom"],
        10,
        0,
        14,
        1.5,
      ],
    },
  });

  map.addLayer({
    id: SELECTED_LAYER,
    type: "circle",
    source: POINTS_SOURCE,
    filter: selectedFilter(selectedPointId),
    paint: {
      "circle-color": "transparent",
      "circle-radius": 10,
      "circle-stroke-color": palette.ink,
      "circle-stroke-width": 3,
    },
  });
}
