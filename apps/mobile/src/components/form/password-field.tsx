import { Eye, EyeOff } from "lucide-react-native";
import { useState } from "react";
import type { ComponentProps } from "react";
import { Pressable, View } from "react-native";

import { useThemeColors } from "@/lib/theme-colors";

import { TextField as TextFieldControl } from "../ui/text-field";
import { FieldErrors } from "./field-errors";
import { useFieldContext } from "./form-context";

type PasswordFieldProps = Omit<
  ComponentProps<typeof TextFieldControl>,
  "value" | "onChangeText" | "onBlur" | "isInvalid" | "trailing"
>;

export function PasswordField(props: PasswordFieldProps) {
  const colors = useThemeColors();

  const field = useFieldContext<string>();
  const [shouldShow, setShouldShow] = useState(false);
  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
  const VisibilityIcon = shouldShow ? EyeOff : Eye;

  return (
    <View className="gap-y-2">
      <TextFieldControl
        {...props}
        isInvalid={isInvalid}
        value={field.state.value}
        onChangeText={field.handleChange}
        onBlur={field.handleBlur}
        secureTextEntry={!shouldShow}
        trailing={
          <Pressable
            accessibilityLabel={shouldShow ? "Hide password" : "Show password"}
            accessibilityRole="button"
            className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
            onPress={() => setShouldShow((current) => !current)}
          >
            <VisibilityIcon
              color={colors.mutedForeground}
              size={20}
              strokeWidth={1.8}
            />
          </Pressable>
        }
      />
      <FieldErrors meta={field.state.meta} />
    </View>
  );
}
