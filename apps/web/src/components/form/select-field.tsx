import { Field, FieldDescription, FieldLabel } from "../ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { useFieldContext } from "./contexts";
import { FieldErrors } from "./field-errors";

type SelectFieldItem<TValue extends string> = {
  label: string;
  value: TValue;
};

type SelectFieldProps<TValue extends string> = {
  description?: string;
  disabled?: boolean;
  items: readonly SelectFieldItem<TValue>[];
  label?: string;
  placeholder?: string;
};

export function SelectField<TValue extends string>({
  description,
  disabled,
  items,
  label,
  placeholder,
}: SelectFieldProps<TValue>) {
  const field = useFieldContext<TValue>();

  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  return (
    <Field aria-invalid={isInvalid}>
      {label ? <FieldLabel htmlFor={field.name}>{label}</FieldLabel> : null}
      <Select
        disabled={disabled}
        items={items}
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
        <SelectTrigger
          aria-invalid={isInvalid}
          className="w-full"
          id={field.name}
          onBlur={field.handleBlur}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldErrors meta={field.state.meta} />
    </Field>
  );
}
