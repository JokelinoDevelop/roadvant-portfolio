import {
  Camera,
  GeoJSONSource,
  Layer,
  Map as MapView,
  ViewAnnotation,
} from "@maplibre/maplibre-react-native";
import type { CameraRef } from "@maplibre/maplibre-react-native";
import type {
  DriverDeliveriesControllerPathResponse,
  DriverDeliveryDetailResponseDtoOutput,
} from "@roadvant/api-client";
import { Check } from "lucide-react-native";
import type { RefObject } from "react";
import { useEffect, useRef } from "react";
import { Linking, Pressable, useColorScheme, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useThemeColors } from "@/lib/theme-colors";

import type { StopMarkerState } from "./delivery-map-geometry";
import {
  breadcrumbSegments,
  deliveryMapBounds,
  lastKnownPosition,
  placedStops,
} from "./delivery-map-geometry";
import TruckMarkerDark from "./markers/marker-truck-dark.svg";
import TruckMarkerLight from "./markers/marker-truck.svg";

const MAP_STYLE_URLS = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
} as const;

const ATTRIBUTION_URL = "https://www.openstreetmap.org/copyright";

type DeliveryMapProps = {
  stops: DriverDeliveryDetailResponseDtoOutput["stops"];
  serverPath: DriverDeliveriesControllerPathResponse["data"];
  localPath: { latitude: number; longitude: number }[];
  /** Keeps stops and the path clear of the floating header and bottom sheet. */
  padding: { top: number; bottom: number };
  /** False until the sheet has been measured; the map then fits once to the real padding. */
  isSheetMeasured: boolean;
  /** Keeps the attribution just above the bottom sheet. */
  attributionBottom: number;
  cameraRef: RefObject<CameraRef | null>;
};

/**
 * Context map for an accepted delivery: stops in plan order, the planned stop
 * order as a dashed line (not a road route), and the recorded breadcrumb.
 * Navigation itself is handed off to the phone's maps app.
 */
export function DeliveryMap({
  stops,
  serverPath,
  localPath,
  padding,
  attributionBottom,
  isSheetMeasured,
  cameraRef,
}: DeliveryMapProps) {
  const colors = useThemeColors();
  const colorScheme = useColorScheme() === "dark" ? "dark" : "light";

  const TruckMarker =
    colorScheme === "dark" ? TruckMarkerDark : TruckMarkerLight;

  const placed = placedStops(stops);
  const segments = breadcrumbSegments(serverPath, localPath);
  const position = lastKnownPosition(serverPath, localPath);

  const bounds = deliveryMapBounds(stops, serverPath, localPath);
  const hasFitToSheet = useRef(false);

  // The sheet is measured after the first frame; fit once to its real height
  // so the current stop is not hidden under it. Later sheet changes (banners,
  // prompts) leave the camera, and the driver's own panning, alone.
  useEffect(() => {
    if (hasFitToSheet.current || !isSheetMeasured || !bounds) {
      return;
    }

    hasFitToSheet.current = true;

    cameraRef.current?.fitBounds(bounds, {
      padding: {
        top: padding.top,
        bottom: padding.bottom,
        left: 48,
        right: 48,
      },
      duration: 0,
    });
  }, [bounds, cameraRef, isSheetMeasured, padding.top, padding.bottom]);

  return (
    <View className="bg-background absolute inset-0">
      <MapView
        style={{ flex: 1 }}
        mapStyle={MAP_STYLE_URLS[colorScheme]}
        attribution={false}
        logo={false}
        compass={false}
        touchPitch={false}
      >
        <Camera
          ref={cameraRef}
          initialViewState={
            bounds
              ? {
                  bounds,
                  padding: {
                    top: padding.top,
                    bottom: padding.bottom,
                    left: 48,
                    right: 48,
                  },
                }
              : { center: [-96, 39], zoom: 3 }
          }
          maxZoom={16}
        />
        {placed.length > 1 ? (
          <GeoJSONSource
            id="planned-order"
            data={{
              type: "Feature",
              properties: {},
              geometry: {
                type: "LineString",
                coordinates: placed.map((marker) => marker.position),
              },
            }}
          >
            <Layer
              id="planned-order-line"
              type="line"
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-color": colors.mutedForeground,
                "line-opacity": 0.55,
                "line-width": 2.5,
                "line-dasharray": [0.1, 2],
              }}
            />
          </GeoJSONSource>
        ) : null}
        {segments.length > 0 ? (
          <GeoJSONSource
            id="breadcrumb"
            data={{
              type: "Feature",
              properties: {},
              geometry: { type: "MultiLineString", coordinates: segments },
            }}
          >
            <Layer
              id="breadcrumb-line"
              type="line"
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{ "line-color": colors.accent, "line-width": 5 }}
            />
          </GeoJSONSource>
        ) : null}
        {position ? (
          <ViewAnnotation id="last-position" lngLat={position} anchor="center">
            <View
              accessible
              accessibilityLabel="Last recorded position"
              accessibilityRole="image"
            >
              <TruckMarker height={28} width={28} />
            </View>
          </ViewAnnotation>
        ) : null}
        {placed.map((marker) => (
          <ViewAnnotation
            key={marker.stop.id}
            id={`stop-${marker.stop.id}`}
            lngLat={marker.position}
            anchor={marker.state === "current" ? "bottom" : "center"}
          >
            <StopPin
              number={marker.number}
              state={marker.state}
              kind={marker.stop.type}
            />
          </ViewAnnotation>
        ))}
      </MapView>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Map data attribution: OpenFreeMap, OpenMapTiles, OpenStreetMap contributors"
        onPress={() => {
          void Linking.openURL(ATTRIBUTION_URL);
        }}
        className="bg-surface/80 absolute left-3 rounded px-1.5 py-0.5"
        style={{ bottom: attributionBottom }}
      >
        <AppText
          // Legal attribution stays legible without growing over the map.
          maxFontSizeMultiplier={1.4}
          className="text-muted-foreground text-[9px] leading-[12px]"
        >
          © OpenFreeMap © OpenMapTiles © OpenStreetMap
        </AppText>
      </Pressable>
      {placed.length === 0 && segments.length === 0 ? (
        <View
          className="absolute inset-x-6 items-center"
          style={{ top: padding.top + 24 }}
        >
          <View className="bg-surface/90 border-border rounded-group border px-4 py-3">
            <AppText className="text-muted-foreground text-meta text-center">
              Stop locations are not on the map yet.
            </AppText>
          </View>
        </View>
      ) : null}
    </View>
  );
}

type StopPinProps = {
  number: number;
  state: StopMarkerState;
  kind: "pickup" | "dropoff";
};

/** A stop on the map: checked when done, numbered otherwise; the current one is labelled. */
function StopPin({ number, state, kind }: StopPinProps) {
  const colors = useThemeColors();

  if (state === "done") {
    return (
      <View className="bg-success border-surface h-6 w-6 items-center justify-center rounded-full border-2">
        <Check color={colors.surface} size={13} strokeWidth={3} />
      </View>
    );
  }

  if (state === "current") {
    return (
      <View className="items-center">
        <View className="bg-primary shadow-float flex-row items-center gap-x-1.5 rounded-full py-1 pr-3 pl-1">
          <View className="bg-primary-foreground h-6 w-6 items-center justify-center rounded-full">
            <AppText weight="semibold" className="text-foreground text-caption">
              {number}
            </AppText>
          </View>
          <AppText
            weight="semibold"
            className="text-primary-foreground text-[12px] leading-[16px]"
          >
            {kind === "pickup" ? "Pickup" : "Drop-off"}
          </AppText>
        </View>
        <View className="bg-primary h-2.5 w-0.5" />
      </View>
    );
  }

  return (
    <View className="bg-surface border-foreground h-7 w-7 items-center justify-center rounded-full border-2">
      <AppText weight="semibold" className="text-caption">
        {number}
      </AppText>
    </View>
  );
}
