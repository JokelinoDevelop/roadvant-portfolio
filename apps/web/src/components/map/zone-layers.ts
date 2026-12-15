// Browser-only: reads theme tokens and adds layers to a MapLibre map.
import type { GeofenceShape } from "@roadvant/shared/geofence";
import type { FeatureCollection, Point } from "geojson";
import type {
  ExpressionSpecification,
  GeoJSONSource,
  MapLibreMap,
} from "maplibre-gl";

import { arrivalAreaFeature } from "./arrival-area-geojson";

/** A company zone as the maps draw it. */
export type MapZone = {
  id: string;
  name: string;
  kind: "yard" | "rest_area" | "restricted" | "other";
  center: { latitude: number; longitude: number };
  area: GeofenceShape;
};

const ZONES_SOURCE = "company-zones";
const MARKERS_SOURCE = "company-zone-markers";
/** The dot drawn at a zone's centre while its shape is too small to see. */
export const ZONE_MARKER_LAYER = `${ZONES_SOURCE}-marker`;
const LAYER_IDS = [
  `${ZONES_SOURCE}-fill`,
  `${ZONES_SOURCE}-line`,
  ZONE_MARKER_LAYER,
] as const;

/** A shape smaller than this across, in pixels, shows as a dot instead. */
const MIN_SHAPE_RADIUS_PX = 8;
/** Web Mercator at zoom 0 with MapLibre's 512 px tiles. */
const METERS_PER_PIXEL_AT_ZOOM_0 = 40_075_016.686 / 512;

/** The zones each map draws, so its markers follow the zoom. */
const drawnZones = new WeakMap<MapLibreMap, readonly MapZone[]>();

export function zonesData(zones: readonly MapZone[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: zones.map((zone) =>
      arrivalAreaFeature(
        zone.area,
        [zone.center.longitude, zone.center.latitude],
        { id: zone.id, name: zone.name, kind: zone.kind }
      )
    ),
  };
}

/** Half the zone's width in metres: its radius, or half its outline's span. */
function zoneRadiusMeters(zone: MapZone) {
  if (zone.area.kind === "circle") {
    return zone.area.radiusMeters;
  }

  const ring = zone.area.outline.coordinates.flat();
  const metersPerDegree = 111_320;
  const longitudes = ring.map(([longitude = 0]) => longitude);
  const latitudes = ring.map(([, latitude = 0]) => latitude);
  const widthMeters =
    (Math.max(...longitudes) - Math.min(...longitudes)) *
    metersPerDegree *
    Math.cos((zone.center.latitude * Math.PI) / 180);
  const heightMeters =
    (Math.max(...latitudes) - Math.min(...latitudes)) * metersPerDegree;

  return Math.max(widthMeters, heightMeters) / 2;
}

/** The zones whose shapes are too small to see at the map's zoom. */
function markersData(map: MapLibreMap): FeatureCollection<Point> {
  const zoom = map.getZoom();
  const zones = drawnZones.get(map) ?? [];

  return {
    type: "FeatureCollection",
    features: zones
      .filter((zone) => {
        const metersPerPixel =
          (METERS_PER_PIXEL_AT_ZOOM_0 *
            Math.cos((zone.center.latitude * Math.PI) / 180)) /
          2 ** zoom;

        return zoneRadiusMeters(zone) / metersPerPixel < MIN_SHAPE_RADIUS_PX;
      })
      .map((zone) => ({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [zone.center.longitude, zone.center.latitude],
        },
        properties: { id: zone.id, name: zone.name, kind: zone.kind },
      })),
  };
}

function refreshMarkers(map: MapLibreMap) {
  map.getSource<GeoJSONSource>(MARKERS_SOURCE)?.setData(markersData(map));
}

/** Each kind's colour against the current basemap. */
function zoneColor(): ExpressionSpecification {
  const styles = getComputedStyle(document.documentElement);
  const dark = document.documentElement.classList.contains("dark");
  const token = (name: string) => styles.getPropertyValue(name).trim();

  return [
    "match",
    ["get", "kind"],
    "yard",
    token(dark ? "--map-zone-yard" : "--success"),
    "rest_area",
    token(dark ? "--map-zone-rest-area" : "--info"),
    "restricted",
    token(dark ? "--map-zone-restricted" : "--destructive"),
    token(dark ? "--map-zone-other" : "--muted-foreground"),
  ];
}

/**
 * Company zones as dashed areas under the trucks and stops, coloured by kind,
 * with a dot at the centre of each zone too small to see at the current
 * zoom, so every zone shows on a map of the whole country. Every map that
 * draws them sits in the navy map panel. Call after the style has loaded.
 */
export function addZoneLayers(
  map: MapLibreMap,
  zones: readonly MapZone[],
  visible = true
) {
  const color = zoneColor();
  const visibility = visible ? "visible" : "none";

  map.addSource(ZONES_SOURCE, { type: "geojson", data: zonesData(zones) });

  map.addLayer({
    id: LAYER_IDS[0],
    type: "fill",
    source: ZONES_SOURCE,
    layout: { visibility },
    paint: { "fill-color": color, "fill-opacity": 0.12 },
  });

  map.addLayer({
    id: LAYER_IDS[1],
    type: "line",
    source: ZONES_SOURCE,
    layout: { visibility },
    paint: {
      "line-color": color,
      "line-width": 1.5,
      "line-dasharray": [2, 2],
    },
  });

  drawnZones.set(map, zones);
  map.addSource(MARKERS_SOURCE, { type: "geojson", data: markersData(map) });

  map.addLayer({
    id: ZONE_MARKER_LAYER,
    type: "circle",
    source: MARKERS_SOURCE,
    layout: { visibility },
    paint: {
      "circle-color": color,
      "circle-radius": 5,
      "circle-stroke-color": color,
      "circle-stroke-opacity": 0.35,
      "circle-stroke-width": 4,
    },
  });

  map.on("zoomend", () => {
    refreshMarkers(map);
  });
}

export function setZonesData(map: MapLibreMap, zones: readonly MapZone[]) {
  map.getSource<GeoJSONSource>(ZONES_SOURCE)?.setData(zonesData(zones));
  drawnZones.set(map, zones);
  refreshMarkers(map);
}

export function setZoneLayersVisible(map: MapLibreMap, visible: boolean) {
  for (const id of LAYER_IDS) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
    }
  }
}

/** Draws one zone's outline heavier, e.g. the one picked in a list. */
export function setSelectedZone(map: MapLibreMap, zoneId: string | null) {
  if (!map.getLayer(LAYER_IDS[1])) {
    return;
  }

  map.setPaintProperty(LAYER_IDS[1], "line-width", [
    "case",
    ["==", ["get", "id"], zoneId ?? ""],
    3,
    1.5,
  ]);
  map.setPaintProperty(LAYER_IDS[0], "fill-opacity", [
    "case",
    ["==", ["get", "id"], zoneId ?? ""],
    0.24,
    0.12,
  ]);
  map.setPaintProperty(ZONE_MARKER_LAYER, "circle-radius", [
    "case",
    ["==", ["get", "id"], zoneId ?? ""],
    7,
    5,
  ]);
  map.setPaintProperty(ZONE_MARKER_LAYER, "circle-stroke-opacity", [
    "case",
    ["==", ["get", "id"], zoneId ?? ""],
    0.7,
    0.35,
  ]);
}
