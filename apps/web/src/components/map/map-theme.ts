// Browser-only: reads the document's theme, so call it from map effects.
import type { StyleSpecification } from "maplibre-gl";

const BASEMAP_STYLE_URLS = {
  dark: "https://tiles.openfreemap.org/styles/dark",
  light: "https://tiles.openfreemap.org/styles/positron",
} as const;

// Matches the tile source's own attribution so MapLibre shows it once, and
// keeps it visible even when the basemap fails to load.
export const BASEMAP_ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>';

export type MapTheme = keyof typeof BASEMAP_STYLE_URLS;

export type MapPalette = {
  theme: MapTheme;
  /** The basemap style for the document's theme. */
  basemapUrl: string;
  land: string;
  surface: string;
  ink: string;
};

/**
 * Where the map sits: on the page, following the document's theme, or inside
 * the dark navy map panel, which is dark in either theme.
 */
export type MapSurface = "page" | "navy";

/**
 * MapLibre paints on a canvas, outside CSS, so the theme and its tokens are
 * read once per map; views on the page remount their map when the theme
 * changes.
 */
export function readMapPalette(surface: MapSurface = "page"): MapPalette {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => styles.getPropertyValue(name).trim();

  // The grey dark style, repainted navy on load by `tintMapPanelBasemap`.
  if (surface === "navy") {
    return {
      basemapUrl: BASEMAP_STYLE_URLS.dark,
      ink: token("--map-foreground"),
      land: token("--map-land"),
      surface: token("--map"),
      theme: "dark",
    };
  }

  const theme: MapTheme = document.documentElement.classList.contains("dark")
    ? "dark"
    : "light";

  return {
    basemapUrl: BASEMAP_STYLE_URLS[theme],
    ink: token("--foreground"),
    land: token("--muted"),
    surface: token("--background"),
    theme,
  };
}

/** Operational maps use a muted light style and the navy panel in dark mode. */
export function readPanelPalette(): MapPalette {
  return readMapPalette(
    document.documentElement.classList.contains("dark") ? "navy" : "page"
  );
}

/** Plain background used when the basemap style itself cannot load. */
export function fallbackStyle(palette: MapPalette): StyleSpecification {
  return {
    version: 8,
    sources: {},
    layers: [
      {
        id: "background",
        type: "background",
        paint: { "background-color": palette.land },
      },
    ],
  };
}
