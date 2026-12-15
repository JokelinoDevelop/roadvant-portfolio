import type React from "react";

import { Field, FieldDescription, FieldLabel } from "../ui/field";
import { Textarea } from "../ui/textarea";
import { useFieldContext } from "./contexts";
import { FieldErrors } from "./field-errors";

type TextareaFieldProps = {
  description?: string;
  label?: string;
} & React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export function TextareaField({
  description,
  label,
  ...props
}: TextareaFieldProps) {
  const field = useFieldContext<string>();

  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  return (
    <Field aria-invalid={isInvalid}>
      {label ? <FieldLabel htmlFor={field.name}>{label}</FieldLabel> : null}
      <Textarea
        aria-invalid={isInvalid}
        id={field.name}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.value)}
        {...props}
      />
      <FieldDescription>{description}</FieldDescription>
      <FieldErrors meta={field.state.meta} />
    </Field>
  );
}
