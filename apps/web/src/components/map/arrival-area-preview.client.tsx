// Browser-only: loaded through React.lazy after hydration, never on the server.
import type { GeofenceShape } from "@roadvant/shared/geofence";
import type { FeatureCollection } from "geojson";
import { MapLibreMap, Marker } from "maplibre-gl";
import type { GeoJSONSource } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import "maplibre-gl/dist/maplibre-gl.css";
import { arrivalAreaFeature } from "./arrival-area-geojson";
import type { MapPosition } from "./arrival-area-geojson";
import { markerElement } from "./map-markers";
import {
  BASEMAP_ATTRIBUTION,
  fallbackStyle,
  readMapPalette,
} from "./map-theme";
import { configureMapWorker } from "./map-worker";

const AREA_SOURCE = "arrival-area";

type ArrivalAreaPreviewProps = {
  center: MapPosition;
  area: GeofenceShape | null;
  /** Recorded positions to show inside the area (evidence); none by default. */
  points?: MapPosition[];
};

const NO_POINTS: MapPosition[] = [];
const POINTS_SOURCE = "arrival-area-points";

function pointsData(points: MapPosition[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: points.map((coordinates) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates },
      properties: {},
    })),
  };
}

function frame(
  map: MapLibreMap,
  area: GeofenceShape | null,
  center: MapPosition
) {
  const ring = arrivalAreaFeature(area, center).geometry.coordinates[0] ?? [
    center,
  ];
  const longitudes = ring.map(([longitude = 0]) => longitude);
  const latitudes = ring.map(([, latitude = 0]) => latitude);

  map.fitBounds(
    [
      [Math.min(...longitudes), Math.min(...latitudes)],
      [Math.max(...longitudes), Math.max(...latitudes)],
    ],
    { padding: 24, duration: 0, maxZoom: 18 }
  );
}

/** A small map of a place's arrival area around its geocoded position. */
export default function ArrivalAreaPreview({
  center,
  area,
  points = NO_POINTS,
}: ArrivalAreaPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const latest = useRef({ center, area, points });
  const [unsupported, setUnsupported] = useState(false);

  useEffect(() => {
    latest.current = { center, area, points };
  });

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    configureMapWorker();
    const palette = readMapPalette();
    let map: MapLibreMap;

    try {
      map = new MapLibreMap({
        container,
        style: palette.basemapUrl,
        center: latest.current.center,
        zoom: 15,
        attributionControl: {
          customAttribution: BASEMAP_ATTRIBUTION,
          compact: true,
        },
        cooperativeGestures: true,
      });
    } catch {
      // Thrown synchronously when WebGL is unavailable.
      // oxlint-disable-next-line react/set-state-in-effect -- Reports a failure from the external map library.
      setUnsupported(true);

      return;
    }

    mapRef.current = map;
    let styleLoaded = false;

    map.on("style.load", () => {
      styleLoaded = true;
      map.addSource(AREA_SOURCE, {
        type: "geojson",
        data: arrivalAreaFeature(latest.current.area, latest.current.center),
      });
      map.addLayer({
        id: `${AREA_SOURCE}-fill`,
        type: "fill",
        source: AREA_SOURCE,
        paint: { "fill-color": palette.ink, "fill-opacity": 0.12 },
      });
      map.addLayer({
        id: `${AREA_SOURCE}-line`,
        type: "line",
        source: AREA_SOURCE,
        paint: { "line-color": palette.ink, "line-width": 1.5 },
      });
      map.addSource(POINTS_SOURCE, {
        type: "geojson",
        data: pointsData(latest.current.points),
      });
      map.addLayer({
        id: POINTS_SOURCE,
        type: "circle",
        source: POINTS_SOURCE,
        paint: {
          "circle-color": palette.ink,
          "circle-radius": 3,
          "circle-stroke-color": palette.surface,
          "circle-stroke-width": 1,
        },
      });
      frame(map, latest.current.area, latest.current.center);
    });

    map.on("error", () => {
      if (!styleLoaded) {
        map.setStyle(fallbackStyle(palette));
      }
    });

    const marker = new Marker({
      element: markerElement("destination", palette.theme, "Address"),
    })
      .setLngLat(latest.current.center)
      .addTo(map);

    return () => {
      marker.remove();
      mapRef.current = null;
      map.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const source = map?.getSource<GeoJSONSource>(AREA_SOURCE);

    if (map && source) {
      source.setData(arrivalAreaFeature(area, center));
      frame(map, area, center);
    }
  }, [area, center]);

  useEffect(() => {
    mapRef.current
      ?.getSource<GeoJSONSource>(POINTS_SOURCE)
      ?.setData(pointsData(points));
  }, [points]);

  if (unsupported) {
    return (
      <p className="text-muted-foreground p-4 text-center text-xs">
        This browser can&apos;t display the map.
      </p>
    );
  }

  return (
    <section
      aria-label="Map of the arrival area"
      className="h-full w-full"
      ref={containerRef}
    />
  );
}
