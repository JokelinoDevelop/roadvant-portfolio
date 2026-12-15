import type { ComponentProps } from "react";

import { Field, FieldContent, FieldDescription, FieldLabel } from "../ui/field";
import { Switch } from "../ui/switch";
import { useFieldContext } from "./contexts";
import { FieldErrors } from "./field-errors";

type SwitchFieldProps = {
  label: string;
  description?: string;
} & Omit<ComponentProps<typeof Switch>, "checked" | "onCheckedChange">;

/** An on/off setting: the switch first, then its label and what it does. */
export function SwitchField({
  label,
  description,
  ...props
}: SwitchFieldProps) {
  const field = useFieldContext<boolean>();

  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  return (
    <Field aria-invalid={isInvalid} orientation="horizontal">
      <Switch
        {...props}
        aria-invalid={isInvalid}
        checked={field.state.value}
        id={field.name}
        onBlur={field.handleBlur}
        onCheckedChange={(checked) => field.handleChange(checked)}
      />
      <FieldContent>
        <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
        {description ? (
          <FieldDescription className="max-w-2xl">
            {description}
          </FieldDescription>
        ) : null}
        <FieldErrors meta={field.state.meta} />
      </FieldContent>
    </Field>
  );
}
