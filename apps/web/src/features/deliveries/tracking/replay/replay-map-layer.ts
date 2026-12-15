// Browser-only: drawn on the MapLibre tracking map.
import type { FeatureCollection } from "geojson";
import { Marker } from "maplibre-gl";
import type {
  FilterSpecification,
  GeoJSONSource,
  LineLayerSpecification,
  MapLibreMap,
} from "maplibre-gl";

import { POINTS_LAYER } from "../tracking-map-layers";
import type { ReplayClock } from "./replay-clock";
import { formatReplaySpeed, formatReplayTime } from "./replay-format";
import { replayPositionAt } from "./replay-timeline";
import type { ReplayPosition, ReplayTimeline } from "./replay-timeline";

const LEGS_SOURCE = "replay-legs";
const DRIVEN_LAYER = "replay-driven";
const CURRENT_SOURCE = "replay-current-leg";
const CURRENT_LAYER = "replay-current-leg";

export type TrackingMapReplay = {
  clock: ReplayClock;
  timeline: ReplayTimeline;
  colorOf: (sessionId: string) => string;
  /** The organization's zone, for the marker's time label. */
  timeZone: string;
};

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

function legsData({ timeline, colorOf }: TrackingMapReplay): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: timeline.legs.map((leg) => ({
      type: "Feature",
      geometry: { type: "LineString", coordinates: [leg.from, leg.to] },
      properties: { color: colorOf(leg.sessionId), endMs: leg.endMs },
    })),
  };
}

function currentLegData(
  { colorOf }: TrackingMapReplay,
  { currentLeg }: ReplayPosition
): FeatureCollection {
  if (!currentLeg) {
    return EMPTY;
  }

  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: [currentLeg.from, currentLeg.to],
        },
        properties: { color: colorOf(currentLeg.sessionId) },
      },
    ],
  };
}

/** Legs that ended by the moment: the n-th smallest end time selects exactly n legs. */
function drivenFilter(
  timeline: ReplayTimeline,
  drivenLegCount: number
): FilterSpecification {
  return [
    "<=",
    ["get", "endMs"],
    timeline.legEndTimes[drivenLegCount - 1] ?? -1,
  ];
}

const drivenPaint: LineLayerSpecification["paint"] = {
  "line-color": ["get", "color"],
  "line-width": 4,
};

/**
 * Adds the driven-route layers beneath the sample dots. The dashed history
 * paths stay visible as the remaining route; driven legs draw solid over them.
 */
export function addReplayLayers(
  map: MapLibreMap,
  replay: TrackingMapReplay | null
) {
  const position = replay
    ? replayPositionAt(replay.timeline, replay.clock.getState().timeMs)
    : null;

  map.addSource(LEGS_SOURCE, {
    type: "geojson",
    data: replay ? legsData(replay) : EMPTY,
  });

  map.addSource(CURRENT_SOURCE, {
    type: "geojson",
    data: replay && position ? currentLegData(replay, position) : EMPTY,
  });

  map.addLayer(
    {
      id: DRIVEN_LAYER,
      type: "line",
      source: LEGS_SOURCE,
      filter:
        replay && position
          ? drivenFilter(replay.timeline, position.drivenLegCount)
          : ["==", 1, 0],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: drivenPaint,
    },
    POINTS_LAYER
  );

  map.addLayer(
    {
      id: CURRENT_LAYER,
      type: "line",
      source: CURRENT_SOURCE,
      layout: { "line-cap": "round" },
      paint: drivenPaint,
    },
    POINTS_LAYER
  );
}

function replayMarkerElement() {
  const element = document.createElement("div");
  element.className = "pointer-events-none flex flex-col items-center gap-1";
  element.setAttribute("role", "img");

  const label = document.createElement("span");

  label.className =
    "bg-background text-foreground rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap tabular-nums shadow-md";

  const dot = document.createElement("span");

  dot.className =
    "bg-primary border-background size-4 rounded-full border-3 shadow-md ring-4 ring-primary/25";

  element.append(label, dot);

  return { element, label };
}

/**
 * Follows the replay clock on the map: moves the marker and the partial leg
 * every frame, and changes the driven-leg filter only when another leg is
 * completed, so the full route is never re-uploaded during playback.
 */
export function attachReplay(map: MapLibreMap, replay: TrackingMapReplay) {
  map.getSource<GeoJSONSource>(LEGS_SOURCE)?.setData(legsData(replay));

  const { element, label } = replayMarkerElement();
  // The label sits above the dot; anchor the dot on the position.
  const marker = new Marker({ element, anchor: "bottom", offset: [0, 8] });
  let drivenLegCount = -1;
  let labelText = "";

  const render = () => {
    const position = replayPositionAt(
      replay.timeline,
      replay.clock.getState().timeMs
    );

    marker.setLngLat(position.position);

    map
      .getSource<GeoJSONSource>(CURRENT_SOURCE)
      ?.setData(currentLegData(replay, position));

    if (
      position.drivenLegCount !== drivenLegCount &&
      map.getLayer(DRIVEN_LAYER)
    ) {
      ({ drivenLegCount } = position);

      map.setFilter(
        DRIVEN_LAYER,
        drivenFilter(replay.timeline, drivenLegCount)
      );
    }

    const nextLabel = [
      formatReplayTime(position.sampleTimeMs, replay.timeZone),
      formatReplaySpeed(position.speedMps),
    ]
      .filter(Boolean)
      .join(" · ");

    if (nextLabel !== labelText) {
      labelText = nextLabel;
      label.textContent = nextLabel;

      element.setAttribute(
        "aria-label",
        `Replay position, location saved ${nextLabel}`
      );
    }
  };

  render();
  marker.addTo(map);
  const unsubscribe = replay.clock.subscribe(render);

  return () => {
    unsubscribe();
    marker.remove();
    map.getSource<GeoJSONSource>(LEGS_SOURCE)?.setData(EMPTY);
    map.getSource<GeoJSONSource>(CURRENT_SOURCE)?.setData(EMPTY);
  };
}
