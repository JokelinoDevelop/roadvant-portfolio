import { useFieldContext } from "@/components/form/contexts";
import { FieldErrors } from "@/components/form/field-errors";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import type { StopMilestoneKind } from "../../deliveries.types";
import { StopDatePicker } from "../stop-date-picker";

type StopProgressManualFieldProps = {
  disabled: boolean;
  title: string;
  type: StopMilestoneKind;
  validationError: string | null;
};

export function StopProgressManualField({
  disabled,
  title,
  type,
  validationError,
}: StopProgressManualFieldProps) {
  const field = useFieldContext<string>();
  const [date, time] = field.state.value.split("T");

  return (
    <Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <FieldLabel htmlFor={`${field.name}-date`}>Date</FieldLabel>
          <StopDatePicker
            date={date ?? ""}
            disabled={disabled}
            id={`${field.name}-date`}
            invalid={
              Boolean(validationError) ||
              (field.state.meta.isTouched && !field.state.meta.isValid)
            }
            label={type}
            onChange={(nextDate) =>
              field.handleChange(`${nextDate}T${time?.slice(0, 5) ?? "09:00"}`)
            }
          />
        </div>
        <div className="space-y-1.5">
          <FieldLabel htmlFor={`${field.name}-time`}>{title} time</FieldLabel>
          <Input
            aria-invalid={
              Boolean(validationError) ||
              (field.state.meta.isTouched && !field.state.meta.isValid)
            }
            disabled={disabled || !date}
            id={`${field.name}-time`}
            onBlur={field.handleBlur}
            onChange={(event) =>
              field.handleChange(`${date}T${event.target.value.slice(0, 5)}`)
            }
            step="60"
            type="time"
            value={time?.slice(0, 5) ?? ""}
          />
        </div>
      </div>
      {validationError ? (
        <p className="text-destructive text-sm" role="alert">
          {validationError}
        </p>
      ) : (
        <FieldErrors meta={field.state.meta} />
      )}
    </Field>
  );
}
