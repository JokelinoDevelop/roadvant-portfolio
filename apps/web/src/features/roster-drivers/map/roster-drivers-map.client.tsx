// Browser-only: loaded through React.lazy after hydration, never on the server.
import { Minus, Plus } from "lucide-react";
import { LngLatBounds, MapLibreMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import { MapPanelButton } from "@/components/app/map-panel";
import {
  drawMapPins,
  removeMapPins,
  emphasise,
} from "@/components/map/grouped-markers";
import type { MapPin } from "@/components/map/grouped-markers";
import {
  readMapPanelColors,
  tintMapPanelBasemap,
} from "@/components/map/map-panel-basemap";
import {
  MAP_PIN_CLASSES,
  MAP_PIN_GROUP_CLASSES,
  mapPinLabel,
} from "@/components/map/map-pins";
import {
  BASEMAP_ATTRIBUTION,
  fallbackStyle,
  readPanelPalette,
} from "@/components/map/map-theme";

import "maplibre-gl/dist/maplibre-gl.css";
import { configureMapWorker } from "@/components/map/map-worker";

import type {
  PlacedRosterDriver,
  RosterDriverAvailabilityStatus,
} from "../roster-drivers.types";

/** The contiguous United States, shown until a driver has a place. */
const DEFAULT_CENTER: [number, number] = [-96.5, 38.5];
const DEFAULT_ZOOM = 3.5;

/** Each availability's dot, in the map's own brighter colours. */
const STATUS_DOT_CLASSES: Record<RosterDriverAvailabilityStatus, string> = {
  free: "bg-success dark:bg-map-on-time",
  on_load: "bg-info",
  pending_request: "bg-warning dark:bg-map-at-risk",
};

type RosterDriversMapProps = {
  /** The drivers with a known place. */
  drivers: readonly PlacedRosterDriver[];
  selectedId: string | null;
  /**
   * The driver last picked in the list: the map goes to them. A new object
   * asks again, so picking the same driver twice returns to them.
   */
  focus: { driverId: string } | null;
  /**
   * A small map of one driver beside their details: framed further out,
   * with no zoom buttons and the map's credits folded away.
   */
  compact?: boolean;
  /** The driver pointed at in the list, whose pin is ringed and named. */
  highlightedId: string | null;
  onSelect: (driverId: string) => void;
  /** Drivers too close to tell apart at any zoom, chosen as one pin. */
  onSelectGroup: (driverIds: string[]) => void;
  onHighlight: (driverId: string | null) => void;
};

/** A dot in the driver's availability colour, named on demand. */
function pinElement(driver: PlacedRosterDriver) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `${MAP_PIN_CLASSES} ${STATUS_DOT_CLASSES[driver.availability.status]}`;
  button.setAttribute("aria-label", driver.name);
  button.append(mapPinLabel(driver.name));

  return button;
}

/** One pin for drivers who would cover each other: how many, named on demand. */
function groupElement(drivers: readonly PlacedRosterDriver[]) {
  const button = document.createElement("button");
  const names = drivers.map((driver) => driver.name).join(", ");

  button.type = "button";
  button.className = MAP_PIN_GROUP_CLASSES;
  button.setAttribute("aria-label", `${drivers.length} drivers: ${names}`);

  button.append(
    String(drivers.length),
    // A long list of names would cover the map: past three, the count says it.
    mapPinLabel(drivers.length <= 3 ? names : `${drivers.length} drivers`)
  );

  return button;
}

/** How close the map goes to a driver picked in the list: their city and its roads. */
const FOCUS_ZOOM = 8;

function boundsOf(drivers: readonly PlacedRosterDriver[]) {
  const bounds = new LngLatBounds();

  for (const { position } of drivers) {
    bounds.extend([position.longitude, position.latitude]);
  }

  return bounds;
}

/** Room for a pin's name and the legend around the framed drivers. */
const FRAME_PADDING = { bottom: 48, left: 56, right: 56, top: 84 };

/** How a view is framed: how close it may go, and the room it keeps. */
type Frame = { maxZoom: number; padding: typeof FRAME_PADDING };

/** The roster's map: close enough to tell neighbouring towns apart. */
const PANEL_FRAME: Frame = { maxZoom: 9, padding: FRAME_PADDING };

/**
 * A small map of one driver: far enough out to show which part of the
 * country they are in, with room for the name above the pin.
 */
const COMPACT_FRAME: Frame = {
  maxZoom: 5.5,
  padding: { bottom: 24, left: 24, right: 24, top: 48 },
};

/** Which drivers are shown, whatever their positions: a new set is framed anew. */
function shownKey(drivers: readonly PlacedRosterDriver[]) {
  return drivers.map((driver) => driver.id).join(",");
}

/**
 * Frames every driver once the map has room to, and returns which drivers
 * it framed: a panel still taking its size cannot fit the padding, and
 * MapLibre then leaves the view alone. Drivers already framed stay put, so
 * a refresh that only moves pins does not move the map.
 */
function frameDrivers(
  map: MapLibreMap,
  drivers: readonly PlacedRosterDriver[],
  framed: string | null,
  frame: Frame,
  /** Frames the same drivers again, for a panel that changed size. */
  again = false
) {
  const key = shownKey(drivers);
  const { clientHeight, clientWidth } = map.getContainer();

  const hasRoom =
    clientWidth > frame.padding.left + frame.padding.right &&
    clientHeight > frame.padding.top + frame.padding.bottom;

  if ((key === framed && !again) || drivers.length === 0 || !hasRoom) {
    return framed;
  }

  map.resize();

  map.fitBounds(boundsOf(drivers), {
    // The first view appears in place; a new tab or search glides to its drivers.
    duration: framed === null || again ? 0 : 600,
    ...frame,
  });

  return key;
}

/**
 * Every driver with a known place on the map, as a dot in their
 * availability's colour that shows their name when pointed at: the truck's
 * live position on a load, otherwise their last drop or home base. Drivers who would cover each other share one pin that counts them;
 * choosing it zooms in until they part, or lists them when they never will.
 * Choosing a pin selects the driver, pointing at one marks their row in the
 * list, and the reverse. The map frames the drivers it is given; a refresh
 * of the same drivers moves the pins and leaves the view alone.
 */
export default function RosterDriversMap({
  drivers,
  selectedId,
  focus,
  compact = false,
  highlightedId,
  onSelect,
  onSelectGroup,
  onHighlight,
}: RosterDriversMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const pinsRef = useRef<MapPin[]>([]);
  /** Draws the pins again for the current zoom; set while drivers are shown. */
  const redrawRef = useRef<(() => void) | null>(null);
  /** The drivers the view was last framed on; null before the first framing. */
  const framedRef = useRef<string | null>(null);
  /** Whether the dispatcher has moved the view since it was framed. */
  const movedRef = useRef(false);
  const [unsupported, setUnsupported] = useState(false);

  const frame = compact ? COMPACT_FRAME : PANEL_FRAME;

  const latest = useRef({
    drivers,
    frame,
    highlightedId,
    onHighlight,
    onSelect,
    onSelectGroup,
    selectedId,
  });

  useEffect(() => {
    latest.current = {
      drivers,
      frame,
      highlightedId,
      onHighlight,
      onSelect,
      onSelectGroup,
      selectedId,
    };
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
    });

    // MapLibre opens its credits on a new map; a small one has no room for
    // them, and they stay one click away behind the "i".
    if (latest.current.frame === COMPACT_FRAME) {
      const foldCredits = () => {
        container
          .querySelector(".maplibregl-ctrl-attrib")
          ?.classList.remove("maplibregl-compact-show");
      };

      // As soon as the style arrives, and again once everything has, since
      // the credits open when their text first fills in.
      map.once("styledata", foldCredits);
      map.once("load", foldCredits);
    }

    // Dragging or zooming by hand; the map's own moves carry no event.
    map.on("movestart", (event) => {
      movedRef.current ||= "originalEvent" in event;
    });

    // Which pins overlap depends on the zoom alone.
    map.on("zoomend", () => redrawRef.current?.());

    map.on("error", () => {
      if (!styleLoaded) {
        map.setStyle(fallbackStyle(palette));
      }
    });

    // The panel follows the page's height; MapLibre only follows the window.
    const resizeObserver = new ResizeObserver(() => {
      map.resize();

      // A view the dispatcher has moved is theirs: only an untouched one
      // follows the panel's size.
      framedRef.current = frameDrivers(
        map,
        latest.current.drivers,
        framedRef.current,
        latest.current.frame,
        !movedRef.current
      );
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      // A new map starts unframed.
      framedRef.current = null;
      mapRef.current = null;
      map.remove();
    };
  }, []);

  useEffect(() => {
    const { current } = mapRef;

    if (!current) {
      return;
    }

    // Named again so the helpers below see a map, never null.
    const map: MapLibreMap = current;

    function draw() {
      removeMapPins(pinsRef.current);

      pinsRef.current = drawMapPins(map, drivers, {
        id: (driver) => driver.id,
        position: (driver) => [
          driver.position.longitude,
          driver.position.latitude,
        ],
        renderSingle: pinElement,
        renderGroup: groupElement,
        padding: FRAME_PADDING,
        onHighlight: (id) => latest.current.onHighlight(id),
        onZoom: () => {
          movedRef.current = true;
        },
        onSelect: (id) => latest.current.onSelect(id),
        onSelectGroup: (ids) => latest.current.onSelectGroup(ids),
      });

      emphasise(
        pinsRef.current,
        latest.current.highlightedId,
        latest.current.selectedId
      );
    }

    redrawRef.current = draw;
    draw();

    // Framing changes the zoom, which draws the pins again for the new view.
    const framed = frameDrivers(
      map,
      drivers,
      framedRef.current,
      latest.current.frame
    );

    if (framed !== framedRef.current) {
      framedRef.current = framed;
      movedRef.current = false;
    }

    return () => {
      redrawRef.current = null;
      removeMapPins(pinsRef.current);
      pinsRef.current = [];
    };
  }, [drivers]);

  useEffect(() => {
    emphasise(pinsRef.current, highlightedId, selectedId);
  }, [highlightedId, selectedId]);

  useEffect(() => {
    const map = mapRef.current;

    const selected = latest.current.drivers.find(
      (driver) => driver.id === selectedId
    );

    // Brings a selected driver into view; one already in view stays put.
    if (map && selected) {
      const place: [number, number] = [
        selected.position.longitude,
        selected.position.latitude,
      ];

      if (!map.getBounds().contains(place)) {
        movedRef.current = true;
        map.easeTo({ center: place });
      }
    }
  }, [selectedId]);

  useEffect(() => {
    const map = mapRef.current;

    const driver = latest.current.drivers.find(
      ({ id }) => id === focus?.driverId
    );

    // Goes to the driver picked in the list, close enough to place them.
    if (map && driver) {
      movedRef.current = true;

      map.flyTo({
        center: [driver.position.longitude, driver.position.latitude],
        duration: 900,
        zoom: Math.max(map.getZoom(), FOCUS_ZOOM),
      });
    }
  }, [focus]);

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
        aria-label="Map of where the drivers are"
        className="h-full w-full"
        ref={containerRef}
      />
      {compact ? null : (
        <div className="absolute top-3.5 right-3.5 flex flex-col gap-1.5">
          <MapPanelButton
            aria-label="Zoom in"
            onClick={() => {
              movedRef.current = true;
              mapRef.current?.zoomIn();
            }}
          >
            <Plus aria-hidden="true" />
          </MapPanelButton>
          <MapPanelButton
            aria-label="Zoom out"
            onClick={() => {
              movedRef.current = true;
              mapRef.current?.zoomOut();
            }}
          >
            <Minus aria-hidden="true" />
          </MapPanelButton>
        </div>
      )}
    </>
  );
}
