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
import { readMapPanelColors, tintMapPanelBasemap } from "./map-panel-basemap";
import {
  BASEMAP_ATTRIBUTION,
  fallbackStyle,
  readPanelPalette,
} from "./map-theme";
import { configureMapWorker } from "./map-worker";

const AREA_SOURCE = "picked-area";
const COORDINATE_DECIMALS = 6;

export type MapView = { center: MapPosition; zoom: number };

type PlacePickerProps = {
  /** The chosen place; null until the user clicks the map. */
  position: MapPosition | null;
  /** Where the map starts when nothing is chosen yet. */
  initialView: MapView;
  /** Drawn around the chosen place, when given. */
  area: GeofenceShape | null;
  disabled: boolean;
  onChange: (position: MapPosition) => void;
};

function rounded([longitude, latitude]: MapPosition): MapPosition {
  const factor = 10 ** COORDINATE_DECIMALS;

  return [
    Math.round(longitude * factor) / factor,
    Math.round(latitude * factor) / factor,
  ];
}

function areaData(
  area: GeofenceShape | null,
  position: MapPosition | null
): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: position && area ? [arrivalAreaFeature(area, position)] : [],
  };
}

/**
 * A map to choose a place on: a click puts the pin there, and the pin can be
 * dragged. Shows the area around the pin as it will be saved. It fills the
 * map panel it sits in.
 */
export default function PlacePicker({
  position,
  initialView,
  area,
  disabled,
  onChange,
}: PlacePickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const latest = useRef({ position, initialView, area, disabled, onChange });
  const [unsupported, setUnsupported] = useState(false);

  useEffect(() => {
    latest.current = { position, initialView, area, disabled, onChange };
  });

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    configureMapWorker();
    const palette = readPanelPalette();
    const colors = readMapPanelColors();
    const start = latest.current.position;
    let map: MapLibreMap;

    try {
      map = new MapLibreMap({
        container,
        style: palette.basemapUrl,
        center: start ?? latest.current.initialView.center,
        zoom: start ? 15 : latest.current.initialView.zoom,
        attributionControl: {
          customAttribution: BASEMAP_ATTRIBUTION,
          compact: true,
        },
      });
    } catch {
      // Thrown synchronously when WebGL is unavailable.
      // oxlint-disable-next-line react/set-state-in-effect -- Reports a failure from the external map library.
      setUnsupported(true);

      return;
    }

    mapRef.current = map;
    let styleLoaded = false;

    const marker = new Marker({
      draggable: true,
      element: markerElement("destination", palette.theme, "Zone center"),
    });

    markerRef.current = marker;

    marker.on("dragend", () => {
      const { lng, lat } = marker.getLngLat();
      latest.current.onChange(rounded([lng, lat]));
    });

    map.on("click", (event) => {
      if (!latest.current.disabled) {
        latest.current.onChange(rounded([event.lngLat.lng, event.lngLat.lat]));
      }
    });

    map.on("style.load", () => {
      styleLoaded = true;
      if (palette.theme === "dark") {
        tintMapPanelBasemap(map, colors);
      }

      map.addSource(AREA_SOURCE, {
        type: "geojson",
        data: areaData(latest.current.area, latest.current.position),
      });

      map.addLayer({
        id: `${AREA_SOURCE}-fill`,
        type: "fill",
        source: AREA_SOURCE,
        paint: { "fill-color": palette.ink, "fill-opacity": 0.16 },
      });

      map.addLayer({
        id: `${AREA_SOURCE}-line`,
        type: "line",
        source: AREA_SOURCE,
        paint: { "line-color": palette.ink, "line-width": 2 },
      });
    });

    map.on("error", () => {
      if (!styleLoaded) {
        map.setStyle(fallbackStyle(palette));
      }
    });

    return () => {
      marker.remove();
      markerRef.current = null;
      mapRef.current = null;
      map.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;

    if (!(map && marker)) {
      return;
    }

    if (position) {
      // The first pin brings the map close enough to see the area around it.
      if (!marker.getElement().isConnected) {
        map.easeTo({ center: position, zoom: Math.max(map.getZoom(), 14) });
      }

      marker.setLngLat(position).addTo(map);
    } else {
      marker.remove();
    }

    marker.setDraggable(!disabled);
    map
      .getSource<GeoJSONSource>(AREA_SOURCE)
      ?.setData(areaData(area, position));
  }, [area, position, disabled]);

  if (unsupported) {
    return (
      <p className="text-map-muted p-4 text-center text-xs">
        This browser can&apos;t display the map, so a place can&apos;t be chosen
        here.
      </p>
    );
  }

  return (
    <section
      aria-label="Map for choosing the zone's place"
      className="h-full w-full"
      ref={containerRef}
    />
  );
}
