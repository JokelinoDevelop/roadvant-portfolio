// Browser-only: reads design tokens, so call it from map effects.
import type { MapLibreMap } from "maplibre-gl";

/*
 * Route colors follow the panel theme. Only dark maps need the navy tint.
 */

export type MapPanelColors = {
  /** The panel's navy, for the basemap's background. */
  background: string;
  /** Basemap fills, retinted from the grey dark style to navy. */
  water: string;
  land: string;
  /** Basemap lines: minor roads and rail, major roads, borders. */
  road: string;
  roadMajor: string;
  border: string;
  /** Place and road names, with a halo in the panel's navy. */
  label: string;
  labelHalo: string;
  onTime: string;
  atRisk: string;
  late: string;
  /** Lines and marks that carry no time state. */
  muted: string;
};

/** The map tokens from `styles.css`, which MapLibre cannot read itself. */
export function readMapPanelColors(
  theme: "light" | "dark" = "dark"
): MapPanelColors {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => styles.getPropertyValue(name).trim();

  const light = theme === "light";

  return {
    atRisk: token(light ? "--warning" : "--map-at-risk"),
    background: token(light ? "--background" : "--map"),
    border: token("--map-border"),
    label: token(light ? "--foreground" : "--map-label"),
    labelHalo: token("--map-label-halo"),
    land: token("--map-land"),
    late: token(light ? "--destructive" : "--map-late"),
    muted: token(light ? "--muted-foreground" : "--map-muted"),
    onTime: token(light ? "--success" : "--map-on-time"),
    road: token("--map-road"),
    roadMajor: token("--map-road-major"),
    water: token("--map-water"),
  };
}

/**
 * Repaints the dark basemap in the panel's navy, so the map reads as part of
 * the panel: land and water fills, roads, borders and labels. Call it on
 * `style.load`. Layer ids are those of the OpenFreeMap dark style.
 */
export function tintMapPanelBasemap(map: MapLibreMap, colors: MapPanelColors) {
  for (const layer of map.getStyle().layers) {
    switch (layer.type) {
      case "background": {
        // The dark style's background is its land.
        map.setPaintProperty(layer.id, "background-color", colors.land);
        break;
      }

      case "fill": {
        map.setPaintProperty(
          layer.id,
          "fill-color",
          layer.id.startsWith("water") ? colors.water : colors.land
        );
        break;
      }

      case "line": {
        map.setPaintProperty(
          layer.id,
          "line-color",
          lineColor(layer.id, colors)
        );
        break;
      }

      case "symbol": {
        map.setPaintProperty(layer.id, "text-color", colors.label);
        map.setPaintProperty(layer.id, "text-halo-color", colors.labelHalo);
        break;
      }

      default: {
        break;
      }
    }
  }
}

function lineColor(layerId: string, colors: MapPanelColors) {
  if (layerId.startsWith("boundary")) {
    return colors.border;
  }

  if (layerId.startsWith("waterway")) {
    return colors.water;
  }

  if (
    layerId.startsWith("highway_motorway") ||
    layerId.startsWith("highway_major")
  ) {
    return colors.roadMajor;
  }

  return colors.road;
}
