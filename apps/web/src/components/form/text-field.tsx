import React from "react";

import { Field, FieldDescription, FieldLabel } from "../ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "../ui/input-group";
import { useFieldContext } from "./contexts";
import { FieldErrors } from "./field-errors";

type TextFieldProps = {
  description?: string;
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
  label?: string;
} & React.InputHTMLAttributes<HTMLInputElement>;

export function TextField({
  description,
  iconRight,
  iconLeft,
  label,
  ...props
}: TextFieldProps) {
  const field = useFieldContext<string>();
  // Two mounted forms can share a field name; an explicit id keeps them apart.
  const inputId = props.id ?? field.name;

  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  return (
    <Field aria-invalid={isInvalid}>
      {label ? <FieldLabel htmlFor={inputId}>{label}</FieldLabel> : null}
      <InputGroup>
        <InputGroupInput
          aria-invalid={isInvalid}
          value={field.state.value}
          onChange={(e) => field.handleChange(e.target.value)}
          onBlur={field.handleBlur}
          {...props}
          id={inputId}
        />
        {iconLeft ? (
          <InputGroupAddon align="inline-start">{iconLeft}</InputGroupAddon>
        ) : null}
        {iconRight ? (
          <InputGroupAddon align="inline-end">{iconRight}</InputGroupAddon>
        ) : null}
      </InputGroup>
      <FieldDescription>{description}</FieldDescription>
      <FieldErrors meta={field.state.meta} />
    </Field>
  );
}
