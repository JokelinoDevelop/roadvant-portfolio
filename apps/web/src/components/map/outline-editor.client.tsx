// Browser-only: loaded through React.lazy after hydration, never on the server.
import type { GeofenceOutline } from "@roadvant/shared/geofence";
import { PenLine } from "lucide-react";
import { MapLibreMap, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import "maplibre-gl/dist/maplibre-gl.css";
import {
  TerraDraw,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
} from "terra-draw";
import type { GeoJSONStoreFeatures } from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { MapPosition } from "./arrival-area-geojson";
import { markerElement } from "./map-markers";
import { readMapPanelColors, tintMapPanelBasemap } from "./map-panel-basemap";
import {
  BASEMAP_ATTRIBUTION,
  fallbackStyle,
  readMapPalette,
} from "./map-theme";
import type { MapSurface } from "./map-theme";
import { configureMapWorker } from "./map-worker";

type OutlineEditorProps = {
  center: MapPosition;
  outline: GeofenceOutline | null;
  onChange: (outline: GeofenceOutline | null) => void;
  disabled: boolean;
  /** What the pin at `center` stands for. */
  centerLabel?: string;
  /**
   * `page`: a 16rem map in a form. `navy`: fills the navy map panel it sits
   * in, with its controls along the bottom.
   */
  surface?: MapSurface;
};

const COORDINATE_DECIMALS = 6;

function round(value: number) {
  const factor = 10 ** COORDINATE_DECIMALS;

  return Math.round(value * factor) / factor;
}

/** The drawn polygon as the shared outline value (closed ring, ~0.1 m precision). */
function toOutline(
  feature: GeoJSONStoreFeatures | undefined
): GeofenceOutline | null {
  if (feature?.geometry.type !== "Polygon") {
    return null;
  }

  const [ring = []] = feature.geometry.coordinates;

  return {
    type: "Polygon",
    coordinates: [
      ring.map(([longitude = 0, latitude = 0]) => [
        round(longitude),
        round(latitude),
      ]),
    ],
  };
}

/**
 * Draws, edits and clears one outline around a place. Whether a truck is
 * inside it, and whether it is valid, is decided by the API's database when
 * the outline is saved; this only edits the shape.
 */
export default function OutlineEditor({
  center,
  outline,
  onChange,
  disabled,
  centerLabel = "Address",
  surface = "page",
}: OutlineEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const drawRef = useRef<TerraDraw | null>(null);
  const latest = useRef({ outline, onChange, center, centerLabel, surface });
  const [drawing, setDrawing] = useState(false);
  const [unsupported, setUnsupported] = useState(false);

  useEffect(() => {
    latest.current = { outline, onChange, center, centerLabel, surface };
  });

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    configureMapWorker();
    const onNavy = latest.current.surface === "navy";
    const palette = readMapPalette(latest.current.surface);
    let map: MapLibreMap;

    try {
      map = new MapLibreMap({
        container,
        style: palette.basemapUrl,
        center: latest.current.center,
        zoom: 16,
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

    let styleLoaded = false;

    map.on("error", () => {
      if (!styleLoaded) {
        map.setStyle(fallbackStyle(palette));
      }
    });

    const marker = new Marker({
      element: markerElement(
        "destination",
        palette.theme,
        latest.current.centerLabel
      ),
    })
      .setLngLat(latest.current.center)
      .addTo(map);

    map.once("style.load", () => {
      styleLoaded = true;

      if (onNavy) {
        tintMapPanelBasemap(map, readMapPanelColors());
      }

      const draw = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map }),
        modes: [
          new TerraDrawPolygonMode(),
          new TerraDrawSelectMode({
            flags: {
              polygon: {
                feature: {
                  draggable: true,
                  coordinates: {
                    draggable: true,
                    deletable: true,
                    midpoints: true,
                  },
                },
              },
            },
          }),
        ],
      });

      draw.start();
      drawRef.current = draw;

      const initial = latest.current.outline;

      if (initial) {
        const ring = initial.coordinates[0] ?? [];
        const longitudes = ring.map(([longitude = 0]) => longitude);
        const latitudes = ring.map(([, latitude = 0]) => latitude);

        map.fitBounds(
          [
            [Math.min(...longitudes), Math.min(...latitudes)],
            [Math.max(...longitudes), Math.max(...latitudes)],
          ],
          { padding: 32, duration: 0 }
        );

        draw.addFeatures([
          {
            type: "Feature",
            geometry: initial,
            properties: { mode: "polygon" },
          },
        ]);
      }

      draw.setMode("select");

      draw.on("finish", () => {
        const [feature] = draw.getSnapshot();
        setDrawing(false);
        draw.setMode("select");
        latest.current.onChange(toOutline(feature));
      });
    });

    return () => {
      drawRef.current?.stop();
      drawRef.current = null;
      marker.remove();
      map.remove();
    };
  }, []);

  function startDrawing() {
    const draw = drawRef.current;

    if (!draw) {
      return;
    }

    // One outline per place: drawing a new one replaces the old.
    draw.clear();
    latest.current.onChange(null);
    draw.setMode("polygon");
    setDrawing(true);
  }

  function clear() {
    drawRef.current?.clear();
    drawRef.current?.setMode("select");
    setDrawing(false);
    latest.current.onChange(null);
  }

  const onNavy = surface === "navy";

  if (unsupported) {
    return (
      <p
        className={cn(
          "p-4 text-center text-xs",
          onNavy ? "text-map-muted" : "text-muted-foreground"
        )}
      >
        This browser can&apos;t display the map, so outlines can&apos;t be drawn
        here.
      </p>
    );
  }

  return (
    <div className={onNavy ? "flex h-full flex-col" : "grid gap-2"}>
      <section
        aria-label="Map for drawing the outline"
        className={
          onNavy
            ? "min-h-0 w-full flex-1"
            : "h-64 overflow-hidden rounded-lg border"
        }
        ref={containerRef}
      />
      <div
        className={cn(
          "flex flex-wrap items-center gap-2",
          onNavy && "px-3.5 pt-2.5 pb-3"
        )}
      >
        <Button
          disabled={disabled}
          onClick={startDrawing}
          size="sm"
          type="button"
          variant={onNavy ? "map" : "outline"}
        >
          <PenLine aria-hidden="true" />
          {outline ? "Redraw outline" : "Draw outline"}
        </Button>
        {outline ? (
          <Button
            disabled={disabled}
            onClick={clear}
            size="sm"
            type="button"
            variant={onNavy ? "map" : "ghost"}
          >
            Clear
          </Button>
        ) : null}
        <span
          className={cn(
            "text-xs",
            onNavy ? "text-map-muted" : "text-muted-foreground"
          )}
        >
          {drawing
            ? "Click each corner, then click the first corner again to finish."
            : "Drag a corner or the whole outline to adjust it."}
        </span>
      </div>
    </div>
  );
}
