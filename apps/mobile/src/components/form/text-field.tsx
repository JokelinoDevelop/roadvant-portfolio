import type { ComponentProps } from "react";
import { View } from "react-native";

import { TextField as TextFieldControl } from "../ui/text-field";
import { FieldErrors } from "./field-errors";
import { useFieldContext } from "./form-context";

type TextFieldProps = Omit<
  ComponentProps<typeof TextFieldControl>,
  "value" | "onChangeText" | "onBlur" | "isInvalid"
>;

export function TextField(props: TextFieldProps) {
  const field = useFieldContext<string>();
  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  return (
    <View className="gap-y-2">
      <TextFieldControl
        {...props}
        isInvalid={isInvalid}
        value={field.state.value}
        onChangeText={field.handleChange}
        onBlur={field.handleBlur}
      />
      <FieldErrors meta={field.state.meta} />
    </View>
  );
}
