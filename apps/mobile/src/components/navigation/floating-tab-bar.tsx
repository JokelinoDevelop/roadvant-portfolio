import { BlurView } from "expo-blur";
import { getFocusedRouteNameFromRoute } from "expo-router/react-navigation";
import type { BottomTabBarProps } from "expo-router/tabs";
import { useEffect, useRef } from "react";
import { Platform, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { exitTiming, moveTiming } from "@/lib/motion/motion";
import { useThemeColors } from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

import { TAB_GAP, TAB_HEIGHT, TAB_WIDTH, TabButton } from "./tab-button";

const barPadding = 6;
const barHeight = TAB_HEIGHT + barPadding * 2;
const barGap = 12;

/** Bottom space that scrollable tab screens reserve so content can clear the floating bar. */
export function useFloatingTabBarClearance() {
  const { bottom } = useSafeAreaInsets();

  return bottom + barGap + barHeight + 16;
}

type FloatingTabBarProps = BottomTabBarProps & {
  /** Route names whose tab shows the attention dot. */
  attentionRouteNames: readonly string[];
};

/**
 * Frosted pill navigation with fixed-width tabs. One highlight slides behind
 * the selected tab the moment it is tapped, without waiting for the screen to
 * render. Hidden while a nested detail screen is focused so detail actions
 * keep the full screen.
 */
export function FloatingTabBar({
  state,
  descriptors,
  navigation,
  insets,
  attentionRouteNames,
}: FloatingTabBarProps) {
  const colors = useThemeColors();
  const focusedRoute = state.routes[state.index];

  const focusedNestedName = focusedRoute
    ? getFocusedRouteNameFromRoute(focusedRoute)
    : undefined;

  const isHidden =
    focusedNestedName !== undefined && focusedNestedName !== "index";

  const hiddenOffset = barHeight + barGap + insets.bottom + 24;
  const offset = useSharedValue(isHidden ? hiddenOffset : 0);

  /** Index the highlight sits at; fractional while it slides. */
  const position = useSharedValue(state.index);
  const targetIndex = useRef(state.index);

  function moveHighlight(index: number) {
    if (targetIndex.current !== index) {
      targetIndex.current = index;
      position.set(withTiming(index, moveTiming));
    }
  }

  // Follows navigation that did not start from a tap, e.g. a deep link.
  useEffect(() => {
    if (targetIndex.current !== state.index) {
      targetIndex.current = state.index;
      position.set(withTiming(state.index, moveTiming));
    }
  }, [position, state.index, targetIndex]);

  useEffect(() => {
    offset.set(
      isHidden
        ? withTiming(hiddenOffset, exitTiming)
        : withTiming(0, moveTiming)
    );
  }, [hiddenOffset, isHidden, offset]);

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.get() }],
  }));

  const highlightStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: position.get() * (TAB_WIDTH + TAB_GAP) }],
  }));

  return (
    <Animated.View
      pointerEvents={isHidden ? "none" : "box-none"}
      accessibilityElementsHidden={isHidden}
      importantForAccessibility={isHidden ? "no-hide-descendants" : "auto"}
      style={[
        {
          position: "absolute",
          left: 0,
          right: 0,
          alignItems: "center",
          bottom: insets.bottom + barGap,
        },
        barStyle,
      ]}
    >
      {/* The shadow sits outside the clipping view; iOS drops shadows on views that clip. */}
      <View className="shadow-float rounded-full">
        <View className="border-border overflow-hidden rounded-full border">
          <BlurView intensity={40} tint="light">
            <View
              className={cn(
                "flex-row",
                Platform.OS === "ios" && "bg-surface/80"
              )}
              style={{
                padding: barPadding,
                columnGap: TAB_GAP,
                // Android draws no blur here, so a solid fill keeps labels readable over content.
                backgroundColor:
                  Platform.OS === "ios" ? undefined : colors.surface,
              }}
            >
              <Animated.View
                className="bg-primary absolute rounded-full"
                style={[
                  {
                    top: barPadding,
                    left: barPadding,
                    width: TAB_WIDTH,
                    height: TAB_HEIGHT,
                  },
                  highlightStyle,
                ]}
              />
              {state.routes.map((route, index) => {
                const descriptor = descriptors[route.key];

                if (!descriptor) {
                  return null;
                }

                const { options } = descriptor;
                const isFocused = state.index === index;

                return (
                  <TabButton
                    key={route.key}
                    index={index}
                    position={position}
                    label={options.title ?? route.name}
                    isFocused={isFocused}
                    needsAttention={attentionRouteNames.includes(route.name)}
                    renderIcon={options.tabBarIcon}
                    onLongPress={() =>
                      navigation.emit({
                        type: "tabLongPress",
                        target: route.key,
                      })
                    }
                    onPress={() => {
                      const event = navigation.emit({
                        type: "tabPress",
                        target: route.key,
                        canPreventDefault: true,
                      });

                      if (!isFocused && !event.defaultPrevented) {
                        moveHighlight(index);
                        navigation.navigate(route.name, route.params);
                      }
                    }}
                  />
                );
              })}
            </View>
          </BlurView>
        </View>
      </View>
    </Animated.View>
  );
}
