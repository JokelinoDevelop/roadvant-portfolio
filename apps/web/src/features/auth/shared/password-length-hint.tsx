import { Circle, CircleCheck } from "lucide-react";

import { PASSWORD_MIN_LENGTH } from "@/lib/schemas/password-schema";
import { cn } from "@/lib/utils";

type PasswordLengthHintProps = {
  /** The password as typed so far. */
  password: string;
};

/**
 * The one password rule, shown under the field before anything is submitted.
 * It is ticked off as soon as the password is long enough.
 */
export function PasswordLengthHint({ password }: PasswordLengthHintProps) {
  const isLongEnough = password.length >= PASSWORD_MIN_LENGTH;
  const Icon = isLongEnough ? CircleCheck : Circle;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5",
        isLongEnough && "text-foreground"
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      At least {PASSWORD_MIN_LENGTH} characters
      {isLongEnough ? <span className="sr-only">(met)</span> : null}
    </span>
  );
}
