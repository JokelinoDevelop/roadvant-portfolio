// Browser-only: loaded through React.lazy after hydration, never on the server.
import { Minus, Plus } from "lucide-react";
import { MapLibreMap, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import "maplibre-gl/dist/maplibre-gl.css";
import { MapPanelButton } from "@/components/app/map-panel";
import { arrivalAreaFeature } from "@/components/map/arrival-area-geojson";
import { markerElement } from "@/components/map/map-markers";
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
  setSelectedZone,
  setZonesData,
  ZONE_MARKER_LAYER,
} from "@/components/map/zone-layers";
import type { MapZone } from "@/components/map/zone-layers";

import type { ZoneTruck } from "./zones.types";

/** The contiguous United States, where the company's first zone is likely. */
const DEFAULT_CENTER: [number, number] = [-96.5, 38.5];
const DEFAULT_ZOOM = 3.5;
const ZONE_FILL_LAYER = "company-zones-fill";
/** A zone is picked by clicking its shape or, zoomed out, its dot. */
const CLICKABLE_LAYERS = [ZONE_FILL_LAYER, ZONE_MARKER_LAYER];

type ZonesOverviewMapProps = {
  zones: readonly MapZone[];
  selectedId: string | null;
  onSelect: (zoneId: string) => void;
  /**
   * Opens on the selected zone instead of on all of them: someone coming
   * back from editing a zone returns to where they were looking.
   */
  focusOnLoad: boolean;
  /** The trucks inside the selected zone that report a position. */
  trucks: readonly ZoneTruck[];
};

/** The bounds around some zones, or null when there are none. */
function zonesBounds(
  zones: readonly MapZone[]
): [[number, number], [number, number]] | null {
  const corners = zones.flatMap((zone) =>
    arrivalAreaFeature(zone.area, [
      zone.center.longitude,
      zone.center.latitude,
    ]).geometry.coordinates.flat()
  );

  if (corners.length === 0) {
    return null;
  }

  const longitudes = corners.map(([longitude = 0]) => longitude);
  const latitudes = corners.map(([, latitude = 0]) => latitude);

  return [
    [Math.min(...longitudes), Math.min(...latitudes)],
    [Math.max(...longitudes), Math.max(...latitudes)],
  ];
}

function zoneIdsOf(zones: readonly MapZone[]) {
  return zones.map((zone) => zone.id).join(",");
}

/** Frames every zone, or the whole country when there are none. */
function fitZones(map: MapLibreMap, zones: readonly MapZone[]) {
  const bounds = zonesBounds(zones);

  if (bounds) {
    map.fitBounds(bounds, { padding: 64, duration: 0, maxZoom: 15 });
  } else {
    map.jumpTo({ center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM });
  }
}

/** Moves the map to the selected zone, if any, and says whether it did. */
function frameSelection(
  map: MapLibreMap,
  zones: readonly MapZone[],
  selectedId: string | null,
  duration?: number
) {
  const selected = zones.find((zone) => zone.id === selectedId);
  const bounds = selected ? zonesBounds([selected]) : null;

  if (bounds) {
    map.fitBounds(bounds, { padding: 96, maxZoom: 14, duration });
  }

  return bounds !== null;
}

/**
 * Every active zone of the company on the map, coloured by kind; zones
 * too small to see at the zoom show as dots, so the opening view of all of
 * them shows each one. A click on a zone selects it; the selected zone is
 * drawn heavier, the map moves to it and the trucks inside it are drawn.
 * With `focusOnLoad` the map opens on the selected zone instead.
 */
export default function ZonesOverviewMap({
  zones,
  selectedId,
  onSelect,
  focusOnLoad,
  trucks,
}: ZonesOverviewMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  // Set once the zone layers exist. `isStyleLoaded()` also waits for tiles,
  // so it is false for a while after the layers can already be updated.
  const layersReadyRef = useRef(false);
  // The zones the map last framed all of, as their ids.
  const framedIdsRef = useRef<string | null>(null);
  const latest = useRef({ zones, selectedId, onSelect, focusOnLoad });
  const [unsupported, setUnsupported] = useState(false);

  useEffect(() => {
    latest.current = { zones, selectedId, onSelect, focusOnLoad };
  });

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    configureMapWorker();
    const palette = readPanelPalette();
    const colors = readMapPanelColors();
    let map: MapLibreMap;

    try {
      map = new MapLibreMap({
        container,
        style: palette.basemapUrl,
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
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

    map.on("style.load", () => {
      styleLoaded = true;

      if (palette.theme === "dark") {
        tintMapPanelBasemap(map, colors);
      }

      addZoneLayers(map, latest.current.zones);
      layersReadyRef.current = true;
      setSelectedZone(map, latest.current.selectedId);

      const focused =
        latest.current.focusOnLoad &&
        frameSelection(map, latest.current.zones, latest.current.selectedId, 0);

      if (!focused) {
        fitZones(map, latest.current.zones);
      }

      framedIdsRef.current = zoneIdsOf(latest.current.zones);
    });

    map.on("click", CLICKABLE_LAYERS, (event) => {
      const zoneId = event.features?.[0]?.properties.id;
      const zone = latest.current.zones.find((item) => item.id === zoneId);

      if (zone) {
        latest.current.onSelect(zone.id);
      }
    });

    map.on("mouseenter", CLICKABLE_LAYERS, () => {
      map.getCanvas().style.cursor = "pointer";
    });

    map.on("mouseleave", CLICKABLE_LAYERS, () => {
      map.getCanvas().style.cursor = "";
    });

    map.on("error", () => {
      if (!styleLoaded) {
        map.setStyle(fallbackStyle(palette));
      }
    });

    // The panel grows with the list beside it; MapLibre only follows the window.
    // Framing is relative to the size, so the view is framed again: on the
    // zone someone chose, or on all of them while none was.
    const resizeObserver = new ResizeObserver(() => {
      map.resize();

      if (!layersReadyRef.current) {
        return;
      }

      const focused =
        latest.current.focusOnLoad &&
        frameSelection(map, latest.current.zones, latest.current.selectedId, 0);

      if (!focused) {
        fitZones(map, latest.current.zones);
      }
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      layersReadyRef.current = false;
      mapRef.current = null;
      map.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;

    if (!(map && layersReadyRef.current)) {
      return;
    }

    setZonesData(map, zones);

    // Refreshed zones (trucks moving in and out) arrive as a new array every
    // minute; only a different set of zones frames them all again, so a zone
    // being looked at stays in view.
    const ids = zoneIdsOf(zones);

    if (ids !== framedIdsRef.current) {
      framedIdsRef.current = ids;
      fitZones(map, zones);
    }
  }, [zones]);

  useEffect(() => {
    const map = mapRef.current;

    if (!(map && layersReadyRef.current)) {
      return;
    }

    setSelectedZone(map, selectedId);
    frameSelection(map, latest.current.zones, selectedId);
  }, [selectedId]);

  useEffect(() => {
    const map = mapRef.current;

    if (!map) {
      return;
    }

    const { theme } = readPanelPalette();

    const markers = trucks.flatMap((truck) => [
      new Marker({ element: markerElement("truck-live", theme, truck.label) })
        .setLngLat([truck.longitude, truck.latitude])
        .addTo(map),
      new Marker({
        anchor: "left",
        element: truckLabelElement(truck.label),
        offset: [16, 0],
      })
        .setLngLat([truck.longitude, truck.latitude])
        .addTo(map),
    ]);

    return () => {
      for (const marker of markers) {
        marker.remove();
      }
    };
  }, [trucks]);

  if (unsupported) {
    return (
      <p className="text-map-muted p-4 text-center text-xs">
        This browser can&apos;t display the map.
      </p>
    );
  }

  return (
    <>
      <section
        aria-label="Map of the company's zones"
        className="h-full w-full"
        ref={containerRef}
      />
      <div className="absolute top-3.5 right-3.5 flex flex-col gap-1.5">
        <MapPanelButton
          aria-label="Zoom in"
          onClick={() => mapRef.current?.zoomIn()}
        >
          <Plus aria-hidden="true" />
        </MapPanelButton>
        <MapPanelButton
          aria-label="Zoom out"
          onClick={() => mapRef.current?.zoomOut()}
        >
          <Minus aria-hidden="true" />
        </MapPanelButton>
      </div>
    </>
  );
}

/** The truck's number beside it, as the dispatch board labels trucks. */
function truckLabelElement(label: string) {
  const element = document.createElement("div");

  element.className =
    "bg-background text-foreground pointer-events-none rounded-md px-1.5 py-0.5 font-mono text-xs font-medium whitespace-nowrap shadow-md";

  element.textContent = label;

  return element;
}
