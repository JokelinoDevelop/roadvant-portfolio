import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "../ui/combobox";
import { Field, FieldDescription, FieldLabel } from "../ui/field";
import { useFieldContext } from "./contexts";
import { FieldErrors } from "./field-errors";

type ComboboxFieldItem<TValue extends string> = {
  label: string;
  value: TValue;
};

type ComboboxFieldProps<TValue extends string> = {
  description?: string;
  disabled?: boolean;
  emptyMessage?: string;
  items: readonly ComboboxFieldItem<TValue>[];
  label?: string;
  placeholder?: string;
};

export function ComboboxField<TValue extends string>({
  description,
  disabled,
  emptyMessage = "No results found.",
  items,
  label,
  placeholder,
}: ComboboxFieldProps<TValue>) {
  const field = useFieldContext<TValue>();

  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  const labelByValue = new Map(items.map((item) => [item.value, item.label]));

  return (
    <Field aria-invalid={isInvalid}>
      {label ? <FieldLabel htmlFor={field.name}>{label}</FieldLabel> : null}
      <Combobox
        disabled={disabled}
        items={items.map((item) => item.value)}
        itemToStringLabel={(value: TValue) => labelByValue.get(value) ?? ""}
        name={field.name}
        onValueChange={(value) => {
          // Base UI clears the value to `null` only for a nullable item, which
          // this field never renders.
          if (value !== null) {
            field.handleChange(value);
          }
        }}
        value={field.state.value}
      >
        <ComboboxInput
          aria-invalid={isInvalid}
          disabled={disabled}
          id={field.name}
          onBlur={field.handleBlur}
          placeholder={placeholder}
        />
        <ComboboxContent>
          <ComboboxEmpty>{emptyMessage}</ComboboxEmpty>
          <ComboboxList>
            {(value: TValue) => (
              <ComboboxItem key={value} value={value}>
                {labelByValue.get(value)}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldErrors meta={field.state.meta} />
    </Field>
  );
}
