import { cn } from "@/lib/utils";

export const VERIFICATION_CODE_LENGTH = 6;

type VerificationCodeFieldProps = {
  id: string;
  /** The digits typed so far. */
  code: string;
  /** Called with digits only, never more than the code's length. */
  onCodeChange: (code: string) => void;
  onBlur: () => void;
  isInvalid: boolean;
  /** While the code is being checked: it keeps focus but takes no typing. */
  readOnly?: boolean;
};

/**
 * The emailed code as six boxes over one real input. One input rather than
 * six keeps what browsers and password managers offer for a code: autofill
 * from the email, pasting the whole code, and plain backspace.
 */
export function VerificationCodeField({
  id,
  code,
  onCodeChange,
  onBlur,
  isInvalid,
  readOnly = false,
}: VerificationCodeFieldProps) {
  const activeSlot = Math.min(code.length, VERIFICATION_CODE_LENGTH - 1);

  return (
    <div className="group/code relative">
      <div aria-hidden="true" className="grid grid-cols-6 gap-2">
        {Array.from({ length: VERIFICATION_CODE_LENGTH }, (_, slot) => (
          <span
            className={cn(
              "border-input bg-background dark:bg-input/30 flex h-13 items-center justify-center rounded-md border font-mono text-xl font-medium shadow-xs transition-colors",
              slot === activeSlot &&
                "group-focus-within/code:border-ring group-focus-within/code:ring-ring/20 group-focus-within/code:ring-3",
              isInvalid && "border-destructive-text",
              readOnly && "bg-wash text-subtle-foreground shadow-none"
            )}
            key={slot}
          >
            {code[slot] ??
              (slot === activeSlot ? (
                <span className="bg-foreground motion-safe:animate-caret-blink hidden h-5 w-px group-focus-within/code:block" />
              ) : null)}
          </span>
        ))}
      </div>
      <input
        aria-invalid={isInvalid}
        autoComplete="one-time-code"
        // Covers the boxes and takes the typing; the boxes show what it holds.
        className="absolute inset-0 size-full cursor-text opacity-0"
        id={id}
        inputMode="numeric"
        onBlur={onBlur}
        onChange={(event) =>
          onCodeChange(
            event.target.value
              .replaceAll(/\D/gu, "")
              .slice(0, VERIFICATION_CODE_LENGTH)
          )
        }
        pattern="\d*"
        readOnly={readOnly}
        type="text"
        value={code}
      />
    </div>
  );
}
