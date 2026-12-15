// Browser-only: loaded through React.lazy after hydration, never on the server.
import { MapLibreMap, Marker } from "maplibre-gl";
import type {
  GeoJSONSource,
  LngLatBoundsLike,
  PaddingOptions,
} from "maplibre-gl";
import { useEffect, useRef } from "react";

import "maplibre-gl/dist/maplibre-gl.css";
import { mapHeaderFreeAreas } from "@/components/app/map-free-areas";
import {
  DESTINATION_ANCHOR_OFFSET,
  DESTINATION_PIN_HEIGHT_PX,
  markerElement,
} from "@/components/map/map-markers";
import {
  readMapPanelColors,
  tintMapPanelBasemap,
} from "@/components/map/map-panel-basemap";
import type { MapPanelColors } from "@/components/map/map-panel-basemap";
import {
  BASEMAP_ATTRIBUTION,
  fallbackStyle,
  readMapPalette,
} from "@/components/map/map-theme";
import { configureMapWorker } from "@/components/map/map-worker";

type Coordinates = { latitude: number; longitude: number };

/** The route's colour: teal on time, red late, muted with no time state. */
export type PublicTrackingMapTone = "on-time" | "late" | "neutral";

type PublicTrackingMapProps = {
  routeLine: Coordinates[];
  position: Coordinates | null;
  tone: PublicTrackingMapTone;
};

type RouteMarkers = { truck: Marker; origin: Marker; destination: Marker };

const ROUTE_SOURCE = "public-route";
const FIT_PADDING_PX = 48;
/** Zoomed to the route, never closer than a city. */
const ROUTE_MAX_ZOOM = 11;
/** A lone position (no located stops) is shown with its region around it. */
const SINGLE_POINT_ZOOM = 6;

function toLngLat({ latitude, longitude }: Coordinates): [number, number] {
  return [longitude, latitude];
}

function routeColor(colors: MapPanelColors, tone: PublicTrackingMapTone) {
  if (tone === "late") {
    return colors.late;
  }

  return tone === "on-time" ? colors.onTime : colors.muted;
}

/**
 * Draws the planned route, its two ends and the approximate current
 * position on the dark panel basemap. Coordinates arrive already rounded by
 * the API, so nothing here can be more precise than the server allows. The
 * basemap is decorative: if it fails the line stays.
 */
export default function PublicTrackingMap({
  routeLine,
  position,
  tone,
}: PublicTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<RouteMarkers | null>(null);
  const colorsRef = useRef<MapPanelColors | null>(null);
  const latest = useRef({ position, routeLine, tone });

  useEffect(() => {
    latest.current = { position, routeLine, tone };
  });

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    configureMapWorker();
    // The hero map always sits in the navy map panel.
    const palette = readMapPalette("navy");
    const colors = readMapPanelColors();
    colorsRef.current = colors;

    const map = new MapLibreMap({
      attributionControl: {
        compact: true,
        customAttribution: BASEMAP_ATTRIBUTION,
      },
      center: [0, 20],
      container,
      cooperativeGestures: true,
      style: palette.basemapUrl,
      zoom: 1,
    });

    mapRef.current = map;

    let styleLoaded = false;

    map.on("style.load", () => {
      styleLoaded = true;
      tintMapPanelBasemap(map, colors);

      map.addSource(ROUTE_SOURCE, {
        data: routeData(latest.current.routeLine),
        type: "geojson",
      });

      map.addLayer({
        id: ROUTE_SOURCE,
        layout: { "line-cap": "round" },
        paint: {
          "line-color": routeColor(colors, latest.current.tone),
          "line-width": 3,
        },
        source: ROUTE_SOURCE,
        type: "line",
      });

      frame(map, latest.current);
    });

    // The panel can be laid out after the map is created (and changes size
    // with the window), so the framing follows the container's size.
    map.on("resize", () => {
      frame(map, latest.current);
    });

    // Start with the credit folded behind its "i" button; on a phone strip
    // the open credit would cover most of the map.
    map.once("load", () => {
      container
        .querySelector(".maplibregl-ctrl-attrib")
        ?.classList.remove("maplibregl-compact-show");
    });

    map.on("error", () => {
      if (!styleLoaded) {
        map.setStyle(fallbackStyle(palette));
      }
    });

    const markers: RouteMarkers = {
      destination: new Marker({
        anchor: "bottom",
        element: markerElement("destination", palette.theme, "Destination"),
        offset: DESTINATION_ANCHOR_OFFSET,
      }),
      origin: new Marker({
        element: markerElement("origin", palette.theme, "Origin"),
      }),
      truck: new Marker({
        element: markerElement(
          "truck-live",
          palette.theme,
          "Latest known position"
        ),
      }),
    };

    markersRef.current = markers;
    placeMarkers(map, markers, latest.current);

    return () => {
      markers.truck.remove();
      markers.origin.remove();
      markers.destination.remove();
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const markers = markersRef.current;
    const colors = colorsRef.current;

    if (!map || !markers || !colors) {
      return;
    }

    placeMarkers(map, markers, { position, routeLine });
    map.getSource<GeoJSONSource>(ROUTE_SOURCE)?.setData(routeData(routeLine));

    if (map.getLayer(ROUTE_SOURCE)) {
      map.setPaintProperty(
        ROUTE_SOURCE,
        "line-color",
        routeColor(colors, tone)
      );
    }

    frame(map, { position, routeLine });
  }, [position, routeLine, tone]);

  return <div className="size-full" ref={containerRef} />;
}

type RoutePoints = { routeLine: Coordinates[]; position: Coordinates | null };

function placeMarkers(
  map: MapLibreMap,
  markers: RouteMarkers,
  { routeLine, position }: RoutePoints
) {
  placeMarker(map, markers.truck, position);
  placeMarker(map, markers.origin, routeLine.at(0) ?? null);

  placeMarker(
    map,
    markers.destination,
    routeLine.length > 1 ? (routeLine.at(-1) ?? null) : null
  );
}

function placeMarker(
  map: MapLibreMap,
  marker: Marker,
  coordinates: Coordinates | null
) {
  if (coordinates) {
    marker.setLngLat(toLngLat(coordinates)).addTo(map);
  } else {
    marker.remove();
  }
}

function routeData(routeLine: Coordinates[]) {
  return {
    geometry: { coordinates: routeLine.map(toLngLat), type: "LineString" },
    properties: {},
    type: "Feature",
  } as const;
}

function frame(map: MapLibreMap, { routeLine, position }: RoutePoints) {
  const points = [...routeLine, ...(position ? [position] : [])];

  if (points.length === 0) {
    return;
  }

  const longitudes = points.map(({ longitude }) => longitude);
  const latitudes = points.map(({ latitude }) => latitude);

  const bounds: LngLatBoundsLike = [
    [Math.min(...longitudes), Math.min(...latitudes)],
    [Math.max(...longitudes), Math.max(...latitudes)],
  ];

  const maxZoom = points.length === 1 ? SINGLE_POINT_ZOOM : ROUTE_MAX_ZOOM;

  map.fitBounds(bounds, {
    duration: 0,
    maxZoom,
    padding: framePadding(map, bounds, maxZoom),
  });
}

/**
 * Keeps the route, its pins and its labels in the map the hero's title and
 * card leave visible: of the free areas, the one that shows the route
 * largest.
 */
function framePadding(
  map: MapLibreMap,
  bounds: LngLatBoundsLike,
  maxZoom: number
): PaddingOptions | number {
  const container = map.getContainer();
  const hero = container.closest("[data-map-hero]");
  const headline = hero?.querySelector("[data-map-hero-headline]");

  if (!headline) {
    return FIT_PADDING_PX;
  }

  const areas = mapHeaderFreeAreas({
    card: hero?.querySelector("[data-map-hero-card]") ?? null,
    container,
    text: headline,
  });

  const { clientWidth: width, clientHeight: height } = container;
  let best: { padding: PaddingOptions; zoom: number } | null = null;

  for (const area of areas) {
    const padding = {
      bottom: height - area.bottom,
      left: area.left,
      right: width - area.right,
      // The destination pin stands above its point; keep its head in view.
      top: area.top + DESTINATION_PIN_HEIGHT_PX,
    };

    const zoom = map.cameraForBounds(bounds, { maxZoom, padding })?.zoom;

    if (zoom !== undefined && (!best || zoom > best.zoom)) {
      best = { padding, zoom };
    }
  }

  return best?.padding ?? FIT_PADDING_PX;
}
