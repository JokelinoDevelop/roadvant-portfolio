import { useState } from "react";
import type { ComponentType, ReactNode, Ref } from "react";
import type { TextInputProps } from "react-native";
import { TextInput, View } from "react-native";
import Animated from "react-native-reanimated";

import { fontFamilies } from "@/lib/fonts";
import { useThemeColors } from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

/** The floated label and value share fixed offsets; beyond this scale they would overlap. */
const maxFontScale = 1.2;

type TextFieldProps = Omit<TextInputProps, "placeholder"> & {
  label: string;
  isInvalid?: boolean;
  /** A 44pt control inside the field's right edge, such as a visibility toggle. */
  trailing?: ReactNode;
  ref?: Ref<TextInput>;
  /**
   * Replaces the native input, e.g. the bottom sheet's input so the sheet
   * tracks the keyboard. A replaced input does not receive `ref`.
   */
  inputComponent?: ComponentType<TextInputProps>;
};

/**
 * Filled field whose label rests inside it like a placeholder and floats above
 * the value while focused or filled.
 */
export function TextField({
  label,
  isInvalid = false,
  trailing,
  ref,
  inputComponent: CustomInput,
  value,
  onFocus,
  onBlur,
  ...props
}: TextFieldProps) {
  const colors = useThemeColors();

  const [isFocused, setIsFocused] = useState(false);
  const isFloating = isFocused || Boolean(value);

  const inputProps: TextInputProps = {
    autoCapitalize: "none",
    ...props,
    accessibilityLabel: label,
    maxFontSizeMultiplier: maxFontScale,
    cursorColor: colors.foreground,
    selectionColor: colors.accent,
    // The input fills the field so any tap focuses it; padding seats the value under the floated label.
    // Plain styles: the sheet's input is not a NativeWind-styled component.
    style: {
      flex: 1,
      color: colors.foreground,
      fontFamily: fontFamilies.regular,
      fontSize: 17,
      paddingTop: 24,
      paddingBottom: 6,
      paddingLeft: 16,
      paddingRight: trailing ? 56 : 16,
    },
    value,
    onBlur: (event) => {
      setIsFocused(false);
      onBlur?.(event);
    },
    onFocus: (event) => {
      setIsFocused(true);
      onFocus?.(event);
    },
  };

  return (
    <View
      className={cn(
        "bg-background min-h-16 rounded-[18px] border-[1.5px] border-transparent",
        isFocused && "border-foreground",
        isInvalid && "border-destructive"
      )}
    >
      <View
        pointerEvents="none"
        className="absolute inset-y-0 right-4 left-4 justify-center"
      >
        <Animated.Text
          maxFontSizeMultiplier={maxFontScale}
          numberOfLines={1}
          style={{
            color: colors.mutedForeground,
            fontFamily: fontFamilies.medium,
            fontSize: 17,
            transformOrigin: "left center",
            transform: [
              { translateY: isFloating ? -14 : 0 },
              { scale: isFloating ? 12 / 17 : 1 },
            ],
            transitionProperty: "transform",
            transitionDuration: 150,
          }}
        >
          {label}
        </Animated.Text>
      </View>
      {CustomInput ? (
        <CustomInput {...inputProps} />
      ) : (
        <TextInput ref={ref} {...inputProps} />
      )}
      {trailing ? (
        <View className="absolute top-0 right-1.5 bottom-0 justify-center">
          {trailing}
        </View>
      ) : null}
    </View>
  );
}
