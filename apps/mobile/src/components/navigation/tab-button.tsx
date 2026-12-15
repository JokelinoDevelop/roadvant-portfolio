import type { BottomTabBarProps } from "expo-router/tabs";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";

import { AppText } from "@/components/ui/app-text";
import { useThemeColors } from "@/lib/theme-colors";

export const TAB_WIDTH = 84;

export const TAB_HEIGHT = 48;

export const TAB_GAP = 4;

const ICON_SIZE = 20;

type TabBarIcon = NonNullable<
  BottomTabBarProps["descriptors"][string]["options"]["tabBarIcon"]
>;

type TabButtonProps = {
  index: number;
  /** The highlight's index, fractional while it slides. */
  position: SharedValue<number>;
  label: string;
  isFocused: boolean;
  needsAttention: boolean;
  renderIcon: TabBarIcon | undefined;
  onPress: () => void;
  onLongPress: () => void;
};

/**
 * One fixed-width tab. Its icon and label are drawn twice, muted and on the
 * highlight's colour, and crossfade as the highlight passes, so the colour
 * change tracks the slide instead of jumping when navigation commits.
 */
export function TabButton({
  index,
  position,
  label,
  isFocused,
  needsAttention,
  renderIcon,
  onPress,
  onLongPress,
}: TabButtonProps) {
  const colors = useThemeColors();

  const onHighlightStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      position.get(),
      [index - 1, index, index + 1],
      [0, 1, 0],
      Extrapolation.CLAMP
    ),
  }));

  const offHighlightStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      position.get(),
      [index - 1, index, index + 1],
      [1, 0, 1],
      Extrapolation.CLAMP
    ),
  }));

  return (
    <Pressable
      accessibilityLabel={needsAttention ? `${label}, new requests` : label}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      style={{ width: TAB_WIDTH, height: TAB_HEIGHT }}
      onPress={onPress}
      onLongPress={onLongPress}
    >
      <Animated.View style={[StyleSheet.absoluteFill, offHighlightStyle]}>
        <TabContent
          label={label}
          color={colors.mutedForeground}
          isFocused={isFocused}
          renderIcon={renderIcon}
        />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, onHighlightStyle]}>
        <TabContent
          label={label}
          color={colors.primaryForeground}
          isFocused={isFocused}
          renderIcon={renderIcon}
        />
      </Animated.View>
      {needsAttention && !isFocused ? (
        <View className="bg-accent border-surface absolute top-1.5 right-6 h-2.5 w-2.5 rounded-full border-2" />
      ) : null}
    </Pressable>
  );
}

type TabContentProps = {
  label: string;
  color: string;
  isFocused: boolean;
  renderIcon: TabBarIcon | undefined;
};

function TabContent({ label, color, isFocused, renderIcon }: TabContentProps) {
  return (
    <View className="flex-1 items-center justify-center gap-y-0.5">
      {renderIcon?.({ focused: isFocused, color, size: ICON_SIZE })}
      <AppText
        weight="semibold"
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        className="text-caption"
        style={{ color }}
      >
        {label}
      </AppText>
    </View>
  );
}
