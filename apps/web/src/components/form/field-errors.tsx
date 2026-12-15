import type { AnyFieldMeta } from "@tanstack/react-form";

import { FieldError } from "../ui/field";
import { getErrorMessages } from "./field-error-messages";

type FieldErrorsProps = {
  meta: AnyFieldMeta;
};

export const FieldErrors = ({ meta }: FieldErrorsProps) => {
  if (!meta.isTouched) return null;

  const [message] = meta.errors.flatMap(getErrorMessages);

  if (!message) return null;

  return (
    <FieldError className="text-destructive motion-safe:animate-fade-in text-sm font-medium">
      {message}
    </FieldError>
  );
};
