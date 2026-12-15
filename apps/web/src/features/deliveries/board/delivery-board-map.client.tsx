// Browser-only: loaded through React.lazy after hydration, never on the server.
import { MapLibreMap } from "maplibre-gl";
import type { GeoJSONSource } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import { foldMapCredits } from "@/components/map/fold-map-credits";
import {
  drawMapPins,
  removeMapPins,
  emphasise,
} from "@/components/map/grouped-markers";
import type { MapPin } from "@/components/map/grouped-markers";
import type { MarkerImages } from "@/components/map/map-markers";
import {
  loadMarkerImages,
  registerMarkerImages,
} from "@/components/map/map-markers";
import {
  readMapPanelColors,
  tintMapPanelBasemap,
} from "@/components/map/map-panel-basemap";
import type { MapPanelColors } from "@/components/map/map-panel-basemap";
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

import "maplibre-gl/dist/maplibre-gl.css";
import type { MapZone } from "@/components/map/zone-layers";

import { fitPoints, fitRoute } from "./board-map-frame";
import {
  STOPS_SOURCE,
  ROUTE_SOURCE,
  deliveryAt,
  stopsData,
  addRouteLayers,
  addStopLayer,
  setRouteData,
} from "./board-map-layers";
import type { BoardTruck, BoardStop } from "./board-map.types";
import type { BoardRoute } from "./board-route";
import {
  isOnPin,
  truckPinElement,
  truckGroupElement,
} from "./board-truck-pins";

type DeliveryBoardMapProps = {
  trucks: BoardTruck[];
  /** Empty while any truck reports: then the trucks tell where the loads are. */
  stops: BoardStop[];
  highlightedId: string | null;
  /** The previewed delivery; its truck is brought into view beside the preview. */
  selectedId: string | null;
  /** The previewed delivery's stops, drawn as a line in its time state. */
  route: BoardRoute | null;
  /** Width a card floating over the map's left edge covers; 0 without one. */
  coveredLeftPx: number;
  onSelect: (deliveryId: string) => void;
  /** Trucks too close to tell apart at any zoom, chosen as one pin. */
  onSelectGroup: (deliveryIds: string[]) => void;
  onHover: (deliveryId: string | null) => void;
  /** The company's zones, drawn under everything while `showZones`. */
  zones: readonly MapZone[];
  showZones: boolean;
};

/**
 * Every tracked truck in the list's view as a dot, coloured by how fresh its
 * position is, that shows its load number when pointed at; without any, the
 * loads' planned stops instead (hollow pickups, filled drop-offs). Trucks
 * that would cover each other share one pin that counts them; choosing it
 * zooms in until they part, or lists them when they never will. Pointing at
 * or selecting a load rings its truck and names it; choosing a truck or stop
 * selects its load. The view frames them once, then stays where the
 * dispatcher puts it.
 */
export default function DeliveryBoardMap({
  trucks,
  stops,
  highlightedId,
  selectedId,
  route,
  coveredLeftPx,
  onSelect,
  onSelectGroup,
  onHover,
  zones,
  showZones,
}: DeliveryBoardMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const pinsRef = useRef<MapPin[]>([]);
  // Draws the pins again for the current view; set while trucks are on the map.
  const redrawRef = useRef<(() => void) | null>(null);
  const framed = useRef(false);
  const userMovedMap = useRef(false);
  const centeredId = useRef<string | null>(null);
  const colorsRef = useRef<MapPanelColors | null>(null);

  const selectedTruck = trucks.find((truck) => truck.deliveryId === selectedId);
  const selectedLongitude = selectedTruck?.longitude;
  const selectedLatitude = selectedTruck?.latitude;

  // The route stands in for a truck that has not reported a position.
  const routeToFrame =
    selectedTruck === undefined &&
    route?.deliveryId === selectedId &&
    route.stops.length > 0
      ? route
      : null;

  const latest = useRef({
    trucks,
    stops,
    route,
    routeToFrame,
    coveredLeftPx,
    highlightedId,
    selectedId,
    onSelect,
    onSelectGroup,
    onHover,
    zones,
    showZones,
  });

  const [unsupported, setUnsupported] = useState(false);
  const [markerError, setMarkerError] = useState<Error | null>(null);

  useEffect(() => {
    latest.current = {
      trucks,
      stops,
      route,
      routeToFrame,
      coveredLeftPx,
      highlightedId,
      selectedId,
      onSelect,
      onSelectGroup,
      onHover,
      zones,
      showZones,
    };
  });

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    configureMapWorker();
    const palette = readPanelPalette();
    const colors = readMapPanelColors(palette.theme);
    colorsRef.current = colors;
    let map: MapLibreMap;

    try {
      map = new MapLibreMap({
        attributionControl: {
          compact: true,
          customAttribution: BASEMAP_ATTRIBUTION,
        },
        center: [-95, 38],
        container,
        cooperativeGestures: true,
        style: palette.basemapUrl,
        zoom: 3,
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

    const markerImages = loadMarkerImages(palette.theme, [
      "origin",
      "destination",
    ]);

    const addLayers = async () => {
      let images: MarkerImages;

      try {
        images = await markerImages;
      } catch (error) {
        // Rethrown during render so the route error boundary reports it; the
        // unmount that follows removes the map.
        setMarkerError(
          new Error("The board map markers could not be loaded.", {
            cause: error,
          })
        );

        return;
      }

      if (mapRef.current !== map) {
        return;
      }

      registerMarkerImages(map, images);
      addZoneLayers(map, latest.current.zones, latest.current.showZones);
      addRouteLayers(map, colors, latest.current.route);
      addStopLayer(map, latest.current.stops);

      // Frames what first arrives, unless the dispatcher moved the map: a
      // selected load without a truck by its route, otherwise every point.
      if (!framed.current && !userMovedMap.current) {
        const initialRoute = latest.current.routeToFrame;

        if (initialRoute) {
          fitRoute(map, initialRoute, latest.current.coveredLeftPx, 0);
          centeredId.current = initialRoute.deliveryId;
          framed.current = true;
        } else {
          framed.current = fitPoints(map, latest.current);
        }
      }

      // The pins were placed for the view before it was framed.
      redrawRef.current?.();
    };

    // Runs for the basemap and again for the fallback style, which replaces all layers.
    map.on("style.load", () => {
      styleLoaded = true;

      if (palette.theme === "dark") {
        tintMapPanelBasemap(map, colors);
      }

      void addLayers();
    });

    map.on("error", () => {
      if (!styleLoaded) {
        map.setStyle(fallbackStyle(palette));
      }
    });

    map.on("movestart", (event) => {
      // Only user gestures carry the originating DOM event.
      if (event.originalEvent) {
        userMovedMap.current = true;
      }
    });

    // Which pins overlap depends on the zoom alone.
    map.on("zoomend", () => redrawRef.current?.());

    map.on("click", (event) => {
      const id = deliveryAt(map, event.point);

      if (id) {
        latest.current.onSelect(id);
      }
    });

    // A truck's pin reports its own pointer; these are for the planned stops.
    map.on("mousemove", (event) => {
      if (isOnPin(event.originalEvent.target)) {
        return;
      }

      const id = deliveryAt(map, event.point);
      map.getCanvas().style.cursor = id ? "pointer" : "";
      latest.current.onHover(id);
    });

    map.on("mouseout", (event) => {
      if (!isOnPin(event.originalEvent.relatedTarget)) {
        latest.current.onHover(null);
      }
    });

    // The panel follows the page's height; MapLibre only follows the window.
    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const { current } = mapRef;

    if (!current) {
      return;
    }

    // Named again so the helpers below see a map, never null.
    const map: MapLibreMap = current;

    map.getSource<GeoJSONSource>(STOPS_SOURCE)?.setData(stopsData(stops));

    function draw() {
      removeMapPins(pinsRef.current);

      pinsRef.current = drawMapPins(map, trucks, {
        id: (truck) => truck.deliveryId,
        position: (truck) => [truck.longitude, truck.latitude],
        renderSingle: truckPinElement,
        renderGroup: truckGroupElement,
        padding: 64,
        onHighlight: (id) => latest.current.onHover(id),
        onZoom: () => {
          userMovedMap.current = true;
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
    if (
      // Before its layers are in, the map's first style load frames it.
      map.getSource(STOPS_SOURCE) !== undefined &&
      !framed.current &&
      !userMovedMap.current &&
      !centeredId.current
    ) {
      framed.current = fitPoints(map, { stops, trucks });
    }

    return () => {
      redrawRef.current = null;
      removeMapPins(pinsRef.current);
      pinsRef.current = [];
    };
  }, [stops, trucks]);

  useEffect(() => {
    emphasise(pinsRef.current, highlightedId, selectedId);
  }, [highlightedId, selectedId]);

  useEffect(() => {
    const map = mapRef.current;
    const colors = colorsRef.current;

    if (!map || !colors || !map.getSource(ROUTE_SOURCE)) {
      return;
    }

    setRouteData(map, colors, route);
  }, [route]);

  useEffect(() => {
    const map = mapRef.current;

    if (map) {
      setZonesData(map, zones);
      setZoneLayersVisible(map, showZones);
    }
  }, [zones, showZones]);

  useEffect(() => {
    const map = mapRef.current;

    if (selectedId === null) {
      centeredId.current = null;
    }

    // Only a new selection moves the map; refreshed positions leave it alone.
    if (!map || selectedId === centeredId.current) {
      return;
    }

    if (routeToFrame) {
      // Before the first framing, that framing frames the route.
      if (framed.current) {
        centeredId.current = selectedId;
        fitRoute(map, routeToFrame, coveredLeftPx, 300);
      }

      return;
    }

    if (selectedLongitude === undefined || selectedLatitude === undefined) {
      return;
    }

    centeredId.current = selectedId;

    // Centred in the part of the map a floating card leaves uncovered.
    map.easeTo({
      center: [selectedLongitude, selectedLatitude],
      duration: 300,
      offset: [coveredLeftPx / 2, 0],
    });
  }, [
    selectedId,
    selectedLatitude,
    selectedLongitude,
    routeToFrame,
    coveredLeftPx,
  ]);

  if (markerError) {
    throw markerError;
  }

  if (unsupported) {
    return (
      <p className="text-muted-foreground flex h-full items-center justify-center p-6 text-center text-sm">
        This browser can&apos;t display the map (WebGL is unavailable).
      </p>
    );
  }

  return (
    <section
      aria-label={
        trucks.length === 0 && stops.length > 0
          ? `Map of ${stops.length} planned ${stops.length === 1 ? "stop" : "stops"}`
          : `Map of ${trucks.length} tracked ${trucks.length === 1 ? "delivery" : "deliveries"}`
      }
      className="h-full w-full"
      ref={containerRef}
    />
  );
}
