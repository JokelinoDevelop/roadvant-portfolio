import { Check, Truck } from "lucide-react-native";
import { useColorScheme, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useThemeColors } from "@/lib/theme-colors";

import BolCapturedDark from "./art/bol-captured-dark.svg";
import BolCapturedLight from "./art/bol-captured.svg";
import MapTileDark from "./art/map-tile-dark.svg";
import MapTileLight from "./art/map-tile.svg";
import DestinationDark from "./art/marker-destination-dark.svg";
import DestinationLight from "./art/marker-destination.svg";
import OriginDark from "./art/marker-origin-dark.svg";
import OriginLight from "./art/marker-origin.svg";
import TruckLiveDark from "./art/marker-truck-live-dark.svg";
import TruckLiveLight from "./art/marker-truck-live.svg";

/**
 * Small, static compositions of the app's own UI for the onboarding slides,
 * so the first thing a driver sees is the product rather than stock art.
 */
export function RequestsVisual() {
  return (
    <View className="w-72 gap-y-3">
      <MiniRequestCard
        broker="Cedar Ridge Freight"
        route="Atlanta, GA → Joliet, IL"
        rate="$1,425"
        badge="New"
      />
      <View className="opacity-60">
        <MiniRequestCard
          broker="Blue River Logistics"
          route="Dallas, TX → Aurora, CO"
          rate="$975"
          badge={null}
        />
      </View>
    </View>
  );
}

type MiniRequestCardProps = {
  broker: string;
  route: string;
  rate: string;
  badge: string | null;
};

function MiniRequestCard({ broker, route, rate, badge }: MiniRequestCardProps) {
  return (
    <View className="bg-surface border-border rounded-card shadow-card gap-y-3 border p-4">
      <View className="flex-row items-center justify-between">
        <AppText weight="semibold" className="text-label">
          {broker}
        </AppText>
        {badge ? (
          <View className="bg-badge-new rounded-full px-2.5 py-0.5">
            <AppText
              weight="semibold"
              className="text-badge-new-foreground text-caption"
            >
              {badge}
            </AppText>
          </View>
        ) : null}
      </View>
      <AppText weight="semibold" className="text-section">
        {route}
      </AppText>
      <AppText tabular weight="semibold" className="text-title">
        {rate}
      </AppText>
    </View>
  );
}

/** Brand art for the slides, light and dark (brand/onboarding, brand/markers). */
function useArt() {
  const dark = useColorScheme() === "dark";

  return {
    BolCaptured: dark ? BolCapturedDark : BolCapturedLight,
    Destination: dark ? DestinationDark : DestinationLight,
    MapTile: dark ? MapTileDark : MapTileLight,
    Origin: dark ? OriginDark : OriginLight,
    TruckLive: dark ? TruckLiveDark : TruckLiveLight,
  };
}

// The map tile's frame. The card is smaller (NativeWind's rem is 14px), so the
// tile scales to fit and markers are placed as fractions of this frame.
const TILE = { height: 256, width: 288 };

// Marker art is drawn at 2x; on the tile it shows at 0.75 of that size.
const MARKER_SCALE = 0.75;

type TileMarker = {
  /** Point on the tile's route the marker marks. */
  at: [x: number, y: number];
  /** The marker's anchor inside its viewBox: centre, or the pin's needle tip. */
  anchor: [x: number, y: number];
  size: [width: number, height: number];
};

const ORIGIN: TileMarker = { anchor: [16, 16], at: [54, 124], size: [32, 32] };
const TRUCK: TileMarker = { anchor: [28, 28], at: [134, 104], size: [56, 56] };

const DESTINATION: TileMarker = {
  anchor: [20, 48],
  at: [214, 62],
  size: [40, 52],
};

function percent(value: number, of: number) {
  return `${(value / of) * 100}%` as const;
}

function tilePosition({ anchor, at, size }: TileMarker) {
  return {
    height: percent(size[1] * MARKER_SCALE, TILE.height),
    left: percent(at[0] - anchor[0] * MARKER_SCALE, TILE.width),
    position: "absolute",
    top: percent(at[1] - anchor[1] * MARKER_SCALE, TILE.height),
    width: percent(size[0] * MARKER_SCALE, TILE.width),
  } as const;
}

export function SharingVisual() {
  const colors = useThemeColors();
  const { Destination, MapTile, Origin, TruckLive } = useArt();

  return (
    <View className="bg-surface border-border rounded-hero shadow-card h-64 w-72 overflow-hidden border">
      <View
        accessibilityElementsHidden
        className="absolute inset-0"
        importantForAccessibility="no-hide-descendants"
      >
        <MapTile height="100%" width="100%" />
        <View style={tilePosition(ORIGIN)}>
          <Origin height="100%" width="100%" />
        </View>
        <View style={tilePosition(TRUCK)}>
          <TruckLive height="100%" width="100%" />
        </View>
        <View style={tilePosition(DESTINATION)}>
          <Destination height="100%" width="100%" />
        </View>
      </View>
      <View className="absolute top-4 left-4">
        <View className="bg-success-muted flex-row items-center gap-x-2 rounded-full px-3 py-1.5">
          <View className="bg-live h-2 w-2 rounded-full" />
          <AppText weight="semibold" className="text-success text-caption">
            Sharing location
          </AppText>
        </View>
      </View>
      <View className="absolute inset-x-4 bottom-4">
        <View className="bg-raised rounded-panel flex-row items-center gap-x-3 px-3 py-2.5">
          <Truck color={colors.foreground} size={18} strokeWidth={1.8} />
          <AppText weight="medium" className="text-meta flex-1">
            The broker sees where you are
          </AppText>
        </View>
      </View>
    </View>
  );
}

export function ProofVisual() {
  const colors = useThemeColors();
  const { BolCaptured } = useArt();

  return (
    <View className="w-72 gap-y-3">
      <View
        accessible
        accessibilityLabel="Bill of lading photographed"
        accessibilityRole="image"
        className="bg-surface border-border rounded-card shadow-card h-40 overflow-hidden border"
      >
        <BolCaptured height="100%" width="100%" />
      </View>
      <View className="bg-success-muted rounded-panel flex-row items-center gap-x-2.5 px-4 py-3">
        <Check color={colors.success} size={18} strokeWidth={2.6} />
        <AppText weight="semibold" className="text-success text-label">
          Proof sent to the broker
        </AppText>
      </View>
    </View>
  );
}
