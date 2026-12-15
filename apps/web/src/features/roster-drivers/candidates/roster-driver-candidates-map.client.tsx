// Browser-only: loaded through React.lazy after hydration, never on the server.
import { LngLatBounds, MapLibreMap, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import "maplibre-gl/dist/maplibre-gl.css";
import { foldMapCredits } from "@/components/map/fold-map-credits";
import { markerElement } from "@/components/map/map-markers";
import {
  BASEMAP_ATTRIBUTION,
  fallbackStyle,
  readMapPalette,
} from "@/components/map/map-theme";
import type { MapTheme } from "@/components/map/map-theme";
import { configureMapWorker } from "@/components/map/map-worker";

import type {
  RosterDriverCandidate,
  RosterDriverCandidates,
} from "../roster-drivers.types";

type Pickup = NonNullable<RosterDriverCandidates["pickup"]>;

type RosterDriverCandidatesMapProps = {
  pickup: Pickup;
  candidates: RosterDriverCandidate[];
  selectedId: string;
  highlightedId: string | null;
  onHighlight: (candidateId: string | null) => void;
  onSelect: (candidateId: string) => void;
};

type CandidateMarkers = {
  origin: HTMLButtonElement | null;
  live: HTMLButtonElement | null;
};

const BASE_CLASSES =
  "border-background flex items-center gap-1 rounded-full border-2 px-1.5 py-0.5 text-2xs font-medium shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40";

/** A labelled pin for a driver's origin: their name, highlighted with the row. */
function originButton(candidate: RosterDriverCandidate, onClick: () => void) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = candidate.name;
  button.title = `${candidate.name}: where they are ranked from`;
  button.className = `${BASE_CLASSES} bg-primary text-primary-foreground`;
  button.addEventListener("click", onClick);

  return button;
}

/** A live truck: a dot in the tracking colour, apart from the origin pin. */
function liveButton(candidate: RosterDriverCandidate, onClick: () => void) {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", `${candidate.name}: live position`);
  button.title = `${candidate.name}: live position`;

  button.className =
    "border-background bg-success size-3.5 rounded-full border-2 shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40";

  button.addEventListener("click", onClick);

  return button;
}

function boundsOf(pickup: Pickup, candidates: RosterDriverCandidate[]) {
  const bounds = new LngLatBounds(
    [pickup.longitude, pickup.latitude],
    [pickup.longitude, pickup.latitude]
  );

  for (const candidate of candidates) {
    for (const place of [
      candidate.origin.coordinates,
      candidate.livePosition,
    ]) {
      if (place) {
        bounds.extend([place.longitude, place.latitude]);
      }
    }
  }

  return bounds;
}

/** Places the pickup and every candidate's markers; returns them by driver. */
function placeMarkers(
  map: MapLibreMap,
  theme: MapTheme,
  pickup: Pickup,
  candidates: RosterDriverCandidate[],
  select: (candidateId: string) => void
) {
  const markers = new Map<string, CandidateMarkers>();

  const placed: Marker[] = [];

  for (const candidate of candidates) {
    const { coordinates } = candidate.origin;

    const origin = coordinates
      ? originButton(candidate, () => select(candidate.id))
      : null;

    const live = candidate.livePosition
      ? liveButton(candidate, () => select(candidate.id))
      : null;

    if (origin && coordinates) {
      placed.push(
        new Marker({ element: origin, anchor: "bottom" })
          .setLngLat([coordinates.longitude, coordinates.latitude])
          .addTo(map)
      );
    }

    if (live && candidate.livePosition) {
      placed.push(
        new Marker({ element: live })
          .setLngLat([
            candidate.livePosition.longitude,
            candidate.livePosition.latitude,
          ])
          .addTo(map)
      );
    }

    markers.set(candidate.id, { origin, live });
  }

  // Added last, so the pickup sits above drivers at the same place.
  placed.push(
    new Marker({ element: markerElement("destination", theme, "Pickup") })
      .setLngLat([pickup.longitude, pickup.latitude])
      .addTo(map)
  );

  return {
    markers,
    remove: () => {
      for (const marker of placed) {
        marker.remove();
      }
    },
  };
}

/** Rings the hovered and the picked driver's pin and lifts it above the others. */
function emphasise(
  markers: Map<string, CandidateMarkers>,
  highlightedId: string | null,
  selectedId: string
) {
  for (const [candidateId, { origin }] of markers) {
    const emphasised =
      candidateId === highlightedId || candidateId === selectedId;

    origin?.classList.toggle("ring-3", emphasised);
    origin?.classList.toggle("ring-warning", emphasised);
    origin?.style.setProperty("z-index", emphasised ? "1" : "");
    origin?.setAttribute("aria-pressed", String(candidateId === selectedId));
  }
}

/**
 * The pickup and where each ranked driver is measured from (and their live
 * truck while on a load), labelled with their names. Hovering a row
 * highlights its marker and the reverse; choosing a marker picks the driver.
 * Optional: the list stays the primary control.
 */
export default function RosterDriverCandidatesMap({
  pickup,
  candidates,
  selectedId,
  highlightedId,
  onHighlight,
  onSelect,
}: RosterDriverCandidatesMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef(new Map<string, CandidateMarkers>());
  const [unsupported, setUnsupported] = useState(false);
  const latest = useRef({ onHighlight, onSelect, highlightedId, selectedId });
  // Only the first view fits everyone; later refreshes leave the map alone.
  // oxlint-disable-next-line react/hook-use-state -- Keep the first bounds across refetches.
  const [initialBounds] = useState(() => boundsOf(pickup, candidates));

  useEffect(() => {
    latest.current = { onHighlight, onSelect, highlightedId, selectedId };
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
        bounds: initialBounds,
        fitBoundsOptions: { padding: 48, maxZoom: 10 },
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
    foldMapCredits(map, container);
    let styleLoaded = false;

    map.on("style.load", () => {
      styleLoaded = true;
    });

    map.on("error", () => {
      if (!styleLoaded) {
        map.setStyle(fallbackStyle(palette));
      }
    });

    return () => {
      mapRef.current = null;
      map.remove();
    };
  }, [initialBounds]);

  useEffect(() => {
    const map = mapRef.current;

    if (!map) {
      return;
    }

    const { markers, remove } = placeMarkers(
      map,
      readMapPalette().theme,
      pickup,
      candidates,
      (candidateId) => latest.current.onSelect(candidateId)
    );

    for (const [candidateId, elements] of markers) {
      for (const element of [elements.origin, elements.live]) {
        element?.addEventListener("mouseenter", () =>
          latest.current.onHighlight(candidateId)
        );

        element?.addEventListener("mouseleave", () =>
          latest.current.onHighlight(null)
        );

        element?.addEventListener("focus", () =>
          latest.current.onHighlight(candidateId)
        );

        element?.addEventListener("blur", () =>
          latest.current.onHighlight(null)
        );
      }
    }

    markersRef.current = markers;
    emphasise(markers, latest.current.highlightedId, latest.current.selectedId);

    return () => {
      markersRef.current = new Map();
      remove();
    };
  }, [pickup, candidates]);

  useEffect(() => {
    emphasise(markersRef.current, highlightedId, selectedId);
  }, [highlightedId, selectedId]);

  if (unsupported) {
    return (
      <p className="text-muted-foreground p-4 text-center text-xs">
        This browser can&apos;t display the map.
      </p>
    );
  }

  return (
    <section
      aria-label="Map of the pickup and the drivers"
      className="size-full"
      ref={containerRef}
    />
  );
}
