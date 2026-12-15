import { useFieldContext } from "@/components/form/contexts";
import { FieldErrors } from "@/components/form/field-errors";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { Field, FieldLabel } from "@/components/ui/field";

import { listSupportedCurrencies } from "./supported-currencies";

type CurrencyFieldProps = { label: string; disabled: boolean };

/**
 * A searchable pick of the currencies the API accepts. The input shows the
 * code; the list and the search also match the currency's name.
 */
export function CurrencyField({ label, disabled }: CurrencyFieldProps) {
  const field = useFieldContext<string>();
  const currencies = listSupportedCurrencies();
  const nameByCode = new Map(currencies.map(({ code, name }) => [code, name]));
  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  return (
    <Field aria-invalid={isInvalid}>
      <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
      <Combobox
        // Enter picks the best match instead of submitting the form.
        autoHighlight
        disabled={disabled}
        filter={(code: string, query) => {
          const needle = query.trim().toLowerCase();

          return (
            code.toLowerCase().includes(needle) ||
            (nameByCode.get(code) ?? "").toLowerCase().includes(needle)
          );
        }}
        items={currencies.map(({ code }) => code)}
        name={field.name}
        onValueChange={(code) => {
          // Base UI clears the value to `null` only for a nullable item, which
          // this field never renders.
          if (code !== null) {
            field.handleChange(code);
          }
        }}
        value={field.state.value}
      >
        <ComboboxInput
          aria-invalid={isInvalid}
          disabled={disabled}
          id={field.name}
          onBlur={field.handleBlur}
        />
        <ComboboxContent className="min-w-60">
          <ComboboxEmpty>No matching currencies.</ComboboxEmpty>
          <ComboboxList>
            {(code: string) => (
              <ComboboxItem key={code} value={code}>
                <span className="w-9 shrink-0 font-medium">{code}</span>
                <span className="text-muted-foreground truncate">
                  {nameByCode.get(code)}
                </span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <FieldErrors meta={field.state.meta} />
    </Field>
  );
}
