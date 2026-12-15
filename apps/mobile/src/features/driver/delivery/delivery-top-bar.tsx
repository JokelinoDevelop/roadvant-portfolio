import {
  ChevronLeft,
  Ellipsis,
  LocateFixed,
  MessageSquare,
} from "lucide-react-native";
import { Pressable, View } from "react-native";

import { LivePill } from "@/components/ui/live-pill";

import type { TrackingIndicator } from "../tracking/tracking-indicator";
import { FloatingIconButton } from "./floating-icon-button";

type DeliveryTopBarProps = {
  /** Distance from the screen top, below the status bar. */
  top: number;
  indicator: TrackingIndicator | null;
  onBack: () => void;
  onRecenter: () => void;
  onMessages: () => void;
  unreadMessageCount: number;
  /** Null when the delivery has no options, e.g. once it is complete. */
  onOptions: (() => void) | null;
  onExplain: (title: string, message: string) => void;
};

/** Back, location-sharing status, messages, recenter and options, floating over the map. */
export function DeliveryTopBar({
  top,
  indicator,
  onBack,
  onRecenter,
  onMessages,
  unreadMessageCount,
  onOptions,
  onExplain,
}: DeliveryTopBarProps) {
  return (
    <View
      className="absolute inset-x-4 flex-row items-center justify-between gap-x-2"
      style={{ top }}
    >
      <FloatingIconButton
        icon={ChevronLeft}
        accessibilityLabel="Back to deliveries"
        onPress={onBack}
      />
      <View className="min-w-0 flex-1 items-center">
        <TrackingStatus indicator={indicator} onExplain={onExplain} />
      </View>
      <View className="flex-row gap-x-2">
        <FloatingIconButton
          icon={MessageSquare}
          accessibilityLabel={
            unreadMessageCount > 0
              ? `Messages, ${unreadMessageCount} unread`
              : "Messages"
          }
          badgeCount={unreadMessageCount}
          onPress={onMessages}
        />
        <FloatingIconButton
          icon={LocateFixed}
          accessibilityLabel="Recenter map"
          onPress={onRecenter}
        />
        {onOptions ? (
          <FloatingIconButton
            icon={Ellipsis}
            accessibilityLabel="Delivery options"
            onPress={onOptions}
          />
        ) : null}
      </View>
    </View>
  );
}

type TrackingStatusProps = {
  indicator: TrackingIndicator | null;
  onExplain: (title: string, message: string) => void;
};

function TrackingStatus({ indicator, onExplain }: TrackingStatusProps) {
  if (!indicator) {
    return null;
  }

  const pill = <LivePill label={indicator.label} tone={indicator.tone} />;
  const { explanation } = indicator;

  // Screen readers announce changes such as a recording gap without refocusing.
  if (!explanation) {
    return <View accessibilityLiveRegion="polite">{pill}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Location sharing: ${indicator.label}`}
      accessibilityHint="Explains this status"
      accessibilityLiveRegion="polite"
      onPress={() => onExplain(indicator.label, explanation)}
    >
      {/* The button already announces the status; the pill must not be a second stop. */}
      <View importantForAccessibility="no-hide-descendants">{pill}</View>
    </Pressable>
  );
}
