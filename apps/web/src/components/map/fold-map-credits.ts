import type { Map as MapLibreMap } from "maplibre-gl";

/**
 * Starts a map with its credits folded behind the "i". MapLibre opens them
 * on a new map, which covers a good part of a small one; they stay one
 * click away. The map needs `attributionControl: { compact: true }`.
 */
export function foldMapCredits(map: MapLibreMap, container: HTMLElement) {
  const fold = () => {
    container
      .querySelector(".maplibregl-ctrl-attrib")
      ?.classList.remove("maplibregl-compact-show");
  };

  // As soon as the style arrives, and again once everything has, since the
  // credits open when their text first fills in.
  map.once("styledata", fold);
  map.once("load", fold);
}
