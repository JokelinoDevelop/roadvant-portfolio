import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { moveTiming } from "@/lib/motion/motion";
import { cn } from "@/lib/utils";

import { AppText } from "./app-text";

type SegmentedOption<Value extends string> = { value: Value; label: string };

type SegmentedControlProps<Value extends string> = {
  accessibilityLabel: string;
  options: readonly SegmentedOption<Value>[];
  value: Value;
  onChange: (value: Value) => void;
};

type SegmentLayout = { x: number; width: number };

/**
 * A pill of mutually exclusive options. The thumb slides to the tapped option
 * straight away, even when the change it triggers takes a moment to render.
 */
export function SegmentedControl<Value extends string>({
  accessibilityLabel,
  options,
  value,
  onChange,
}: SegmentedControlProps<Value>) {
  const [selected, setSelected] = useState(value);
  const [lastValue, setLastValue] = useState(value);
  const [layouts, setLayouts] = useState<(SegmentLayout | undefined)[]>([]);
  const thumbX = useSharedValue(0);
  const thumbWidth = useSharedValue(0);
  const placedIndex = useRef<number | null>(null);

  const isMeasured =
    options.length > 0 && options.every((_, index) => layouts[index]);

  /** Slides the thumb to a segment that was already measured. */
  function slideThumb(index: number) {
    const layout = layouts[index];

    if (!layout || placedIndex.current === index) {
      return;
    }

    placedIndex.current = index;
    thumbX.set(withTiming(layout.x, moveTiming));
    thumbWidth.set(withTiming(layout.width, moveTiming));
  }

  // Follows changes made elsewhere, such as a form reset.
  if (value !== lastValue) {
    setLastValue(value);
    setSelected(value);
  }

  useEffect(() => {
    if (!isMeasured) {
      return;
    }

    const index = options.findIndex((option) => option.value === selected);

    slideThumb(index);
  });

  const thumbStyle = useAnimatedStyle(() => ({
    width: thumbWidth.get(),
    transform: [{ translateX: thumbX.get() }],
  }));

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="tablist"
      className="bg-track flex-row rounded-full p-[3px]"
    >
      {isMeasured ? (
        <Animated.View
          className="bg-surface shadow-thumb absolute top-[3px] left-0 h-[38px] rounded-full"
          style={thumbStyle}
        />
      ) : null}
      {options.map((option, index) => {
        const isSelected = option.value === selected;

        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            hitSlop={{ top: 6, bottom: 6 }}
            className={cn(
              // The pre-measure thumb classes come and go; keep the segment mounted when they do.
              "will-change-variable h-[38px] justify-center rounded-full px-4",
              // Until every segment is measured the selected one draws its own thumb.
              isSelected && !isMeasured && "bg-surface shadow-thumb"
            )}
            onLayout={(event) => {
              const { x, width } = event.nativeEvent.layout;

              // The thumb sits under the selected segment from its first frame
              // and follows it through relayouts (font scale, rotation).
              if (isSelected) {
                placedIndex.current = index;
                thumbX.set(x);
                thumbWidth.set(width);
              }

              setLayouts((current) => {
                const previous = current[index];

                if (previous?.x === x && previous.width === width) {
                  return current;
                }

                const next = [...current];
                next[index] = { x, width };

                return next;
              });
            }}
            onPress={() => {
              if (option.value === selected) {
                return;
              }

              slideThumb(index);
              setSelected(option.value);
              onChange(option.value);
            }}
          >
            <AppText
              // One weight for every state, so segments keep their width as the thumb moves.
              weight="semibold"
              className={cn(
                "text-meta",
                isSelected ? "text-foreground" : "text-muted-foreground"
              )}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
