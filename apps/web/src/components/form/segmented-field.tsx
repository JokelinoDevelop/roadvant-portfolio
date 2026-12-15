import { Field, FieldDescription, FieldTitle } from "../ui/field";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { useFieldContext } from "./contexts";
import { FieldErrors } from "./field-errors";

type SegmentedFieldItem<TValue extends string> = {
  label: string;
  value: TValue;
};

type SegmentedFieldProps<TValue extends string> = {
  label: string;
  items: readonly SegmentedFieldItem<TValue>[];
  description?: string;
  disabled?: boolean;
};

/** One choice from a few short options, all visible at once. */
export function SegmentedField<TValue extends string>({
  label,
  items,
  description,
  disabled = false,
}: SegmentedFieldProps<TValue>) {
  const field = useFieldContext<TValue>();
  const labelId = `${field.name}-label`;

  return (
    <Field>
      <FieldTitle className="text-control" id={labelId}>
        {label}
      </FieldTitle>
      <ToggleGroup
        aria-labelledby={labelId}
        className="max-w-full flex-wrap self-start"
        onValueChange={(next) => {
          const picked = items.find((item) => item.value === next[0]);

          // Pressing the chosen option again would clear it; keep it chosen.
          if (picked) {
            field.handleChange(picked.value);
          }
        }}
        value={[field.state.value]}
        variant="segmented"
      >
        {items.map((item) => (
          <ToggleGroupItem
            disabled={disabled}
            key={item.value}
            value={item.value}
          >
            {item.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldErrors meta={field.state.meta} />
    </Field>
  );
}
