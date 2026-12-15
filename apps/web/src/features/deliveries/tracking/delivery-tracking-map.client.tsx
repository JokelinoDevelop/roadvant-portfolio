// Browser-only: loaded through React.lazy after hydration, never on the server.
import { MapLibreMap, Marker } from "maplibre-gl";
import type { GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import "maplibre-gl/dist/maplibre-gl.css";
import { z } from "zod";

import {
  readMapPanelColors,
  tintMapPanelBasemap,
} from "@/components/map/map-panel-basemap";
import {
  BASEMAP_ATTRIBUTION,
  fallbackStyle,
  readPanelPalette,
} from "@/components/map/map-theme";
import { configureMapWorker } from "@/components/map/map-worker";
import {
  addZoneLayers,
  setZoneLayersVisible,
  setZonesData,
} from "@/components/map/zone-layers";
import type { MapZone } from "@/components/map/zone-layers";

import { addReplayLayers, attachReplay } from "./replay/replay-map-layer";
import type { TrackingMapReplay } from "./replay/replay-map-layer";
import {
  addHistoryLayers,
  AREAS_SOURCE,
  areasData,
  fitToBounds,
  lastPositionElement,
  PATHS_SOURCE,
  pathsData,
  POINTS_LAYER,
  POINTS_SOURCE,
  pointsData,
  SELECTED_LAYER,
  selectedFilter,
  stopMarker,
} from "./tracking-map-layers";
import type {
  TrackingMapArea,
  TrackingMapBounds,
  TrackingMapLastPosition,
  TrackingMapPath,
  TrackingMapPoint,
  TrackingMapStop,
} from "./tracking-map-layers";

const CLICK_TOLERANCE_PX = 6;

type BasemapProblem = "unavailable" | "partial" | null;

type DeliveryTrackingMapProps = {
  points: TrackingMapPoint[];
  paths: TrackingMapPath[];
  stops: TrackingMapStop[];
  /** The stops' arrival areas, where a truck counts as at the stop. */
  areas: TrackingMapArea[];
  lastPosition: TrackingMapLastPosition | null;
  /** The area to frame: stops, connected paths and the last position. */
  bounds: TrackingMapBounds | null;
  selectedPointId: string | null;
  onSelectPoint: (pointId: string | null) => void;
  /** The view refits when this changes (e.g. on completion) unless the user moved it. */
  fitKey: string;
  /** Playback over the recorded samples; null when nothing was recorded. */
  replay: TrackingMapReplay | null;
  /** The company's zones, drawn under everything while `showZones`. */
  zones: readonly MapZone[];
  showZones: boolean;
};

const pointIdSchema = z.string();

/**
 * Renders recorded samples as map layers (never one DOM node per point) with
 * dashed approximate connections. Stops and the last recorded position are a
 * handful of DOM markers, which need no font glyphs from the basemap. The
 * basemap follows the page theme. If OpenFreeMap fails, everything else stays visible
 * on a plain background.
 */
export default function DeliveryTrackingMap({
  points,
  paths,
  stops,
  areas,
  lastPosition,
  bounds,
  selectedPointId,
  onSelectPoint,
  fitKey,
  replay,
  zones,
  showZones,
}: DeliveryTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const fittedKey = useRef<string | null>(null);
  // Once the broker pans or zooms, later pages must not move the view.
  const userMovedMap = useRef(false);

  // Map event handlers and style reloads read the newest props from here.
  const latest = useRef({
    points,
    paths,
    areas,
    bounds,
    selectedPointId,
    onSelectPoint,
    replay,
    zones,
    showZones,
  });

  useEffect(() => {
    latest.current = {
      points,
      paths,
      areas,
      bounds,
      selectedPointId,
      onSelectPoint,
      replay,
      zones,
      showZones,
    };
  });

  const [basemapProblem, setBasemapProblem] = useState<BasemapProblem>(null);
  const [unsupported, setUnsupported] = useState(false);

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    configureMapWorker();
    const palette = readPanelPalette();
    let map: MapLibreMap;

    try {
      map = new MapLibreMap({
        container,
        style: palette.basemapUrl,
        center: [0, 20],
        zoom: 1,
        attributionControl: {
          compact: true,
          customAttribution: BASEMAP_ATTRIBUTION,
        },
        cooperativeGestures: true,
      });
    } catch {
      // Thrown synchronously when WebGL is unavailable.
      // oxlint-disable-next-line react/set-state-in-effect -- Reports a failure from the external map library.
      setUnsupported(true);

      return;
    }

    // The credits open from their "i" instead of starting open over a map
    // that may be only a column wide.
    const credits = container.querySelector(".maplibregl-ctrl-attrib");
    credits?.classList.remove("maplibregl-compact-show");
    credits?.removeAttribute("open");

    mapRef.current = map;
    // A new instance (e.g. after a remount) has not been fitted yet.
    fittedKey.current = null;
    userMovedMap.current = false;
    let styleLoaded = false;

    // Runs for the basemap and again for the fallback style, which replaces
    // all layers.
    map.on("style.load", () => {
      styleLoaded = true;

      if (palette.theme === "dark") {
        tintMapPanelBasemap(map, readMapPanelColors());
      }

      addZoneLayers(map, latest.current.zones, latest.current.showZones);
      addHistoryLayers(map, latest.current, palette);
      addReplayLayers(map, latest.current.replay);
    });

    // A fit requested before the map finished loading does not stick; frame
    // the history again once it has, unless the broker already moved the view.
    map.once("load", () => {
      if (!userMovedMap.current && latest.current.bounds) {
        fitToBounds(map, latest.current.bounds);
      }
    });

    map.on("error", (event) => {
      if (!styleLoaded) {
        setBasemapProblem("unavailable");
        map.setStyle(fallbackStyle(palette));
      } else if ("sourceId" in event && event.sourceId !== POINTS_SOURCE) {
        setBasemapProblem((problem) => problem ?? "partial");
      }
    });

    map.on("movestart", (event) => {
      // Only user gestures carry the originating DOM event.
      if (event.originalEvent) {
        userMovedMap.current = true;
      }
    });

    map.on("click", (event) => {
      // Dots are only a few pixels wide; accept clicks slightly beside them.
      const { x, y } = event.point;

      const [feature] = map.queryRenderedFeatures(
        [
          [x - CLICK_TOLERANCE_PX, y - CLICK_TOLERANCE_PX],
          [x + CLICK_TOLERANCE_PX, y + CLICK_TOLERANCE_PX],
        ],
        { layers: [POINTS_LAYER] }
      );

      const pointId = pointIdSchema.safeParse(feature?.properties.id);

      latest.current.onSelectPoint(pointId.success ? pointId.data : null);
    });

    const showPointer = (event: MapLayerMouseEvent) => {
      event.target.getCanvas().style.cursor = "pointer";
    };

    const hidePointer = (event: MapLayerMouseEvent) => {
      event.target.getCanvas().style.cursor = "";
    };

    map.on("mouseenter", POINTS_LAYER, showPointer);
    map.on("mouseleave", POINTS_LAYER, hidePointer);

    return () => {
      mapRef.current = null;
      map.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    map?.getSource<GeoJSONSource>(POINTS_SOURCE)?.setData(pointsData(points));
    map?.getSource<GeoJSONSource>(PATHS_SOURCE)?.setData(pathsData(paths));
  }, [points, paths]);

  useEffect(() => {
    mapRef.current
      ?.getSource<GeoJSONSource>(AREAS_SOURCE)
      ?.setData(areasData(areas));
  }, [areas]);

  useEffect(() => {
    const map = mapRef.current;

    if (map) {
      setZonesData(map, zones);
      setZoneLayersVisible(map, showZones);
    }
  }, [zones, showZones]);

  useEffect(() => {
    const map = mapRef.current;

    if (!map) {
      return;
    }

    const markers = stops.map((stop) => stopMarker(stop).addTo(map));

    return () => {
      for (const marker of markers) {
        marker.remove();
      }
    };
  }, [stops]);

  useEffect(() => {
    const map = mapRef.current;

    if (!(map && lastPosition)) {
      return;
    }

    const marker = new Marker({
      element: lastPositionElement(lastPosition, readPanelPalette().theme),
    })
      .setLngLat([lastPosition.longitude, lastPosition.latitude])
      .addTo(map);

    return () => {
      marker.remove();
    };
  }, [lastPosition]);

  useEffect(() => {
    const map = mapRef.current;

    if (!(map && replay)) {
      return;
    }

    return attachReplay(map, replay);
  }, [replay]);

  useEffect(() => {
    const map = mapRef.current;

    if (map?.getLayer(SELECTED_LAYER)) {
      map.setFilter(SELECTED_LAYER, selectedFilter(selectedPointId));
    }
  }, [selectedPointId]);

  useEffect(() => {
    const map = mapRef.current;
    const frame = latest.current.bounds;

    if (
      !map ||
      !frame ||
      fittedKey.current === fitKey ||
      userMovedMap.current
    ) {
      return;
    }

    fittedKey.current = fitKey;
    fitToBounds(map, frame);
  }, [fitKey]);

  if (unsupported) {
    return (
      <p className="text-muted-foreground flex h-full items-center justify-center p-6 text-center text-sm">
        This browser can&apos;t display the map (WebGL is unavailable).
      </p>
    );
  }

  return (
    <div className="relative h-full w-full">
      <section
        aria-label={`Map of ${stops.length} stops and ${points.length} recorded locations`}
        className="h-full w-full"
        ref={containerRef}
      />
      {basemapProblem ? (
        <output className="bg-background/90 absolute top-2 left-2 rounded-md border px-2 py-1 text-xs shadow-sm">
          {basemapProblem === "unavailable"
            ? "Map background couldn't load. Recorded locations are still shown."
            : "Some map tiles couldn't load."}
        </output>
      ) : null}
    </div>
  );
}
