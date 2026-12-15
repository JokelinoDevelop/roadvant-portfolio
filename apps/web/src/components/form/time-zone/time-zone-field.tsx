import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";

import { useFieldContext } from "../contexts";
import { FieldErrors } from "../field-errors";
import { TimeZoneCombobox } from "./time-zone-combobox";

type TimeZoneFieldProps = {
  /** The saved zone, kept in the list even if the runtime no longer lists it. */
  initialTimeZone: string;
  disabled: boolean;
  /** A line under the picker, where the label alone would not say enough. */
  description?: string;
};

/** The zone picker as a labelled TanStack Form field. */
export function TimeZoneField({
  initialTimeZone,
  disabled,
  description,
}: TimeZoneFieldProps) {
  const field = useFieldContext<string>();
  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  return (
    <Field aria-invalid={isInvalid}>
      <FieldLabel htmlFor={field.name}>Time zone</FieldLabel>
      <TimeZoneCombobox
        disabled={disabled}
        id={field.name}
        invalid={isInvalid}
        name={field.name}
        onBlur={field.handleBlur}
        onChange={field.handleChange}
        savedTimeZone={initialTimeZone}
        value={field.state.value}
      />
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldErrors meta={field.state.meta} />
    </Field>
  );
}
