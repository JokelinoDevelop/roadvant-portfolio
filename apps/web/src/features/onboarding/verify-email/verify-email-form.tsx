import { ApiError } from "@roadvant/api-client";
import { useEffect } from "react";
import type { FormEvent } from "react";

import { FormAlert } from "@/components/app/form-alert";
import { FieldErrors } from "@/components/form/field-errors";
import { useAppForm } from "@/components/form/hooks";
import { Field, FieldLabel } from "@/components/ui/field";
import { authLinkClassName } from "@/features/auth/auth-split-layout";
import { useDesktopAutoFocus } from "@/features/auth/shared/use-desktop-auto-focus";
import { cn } from "@/lib/utils";

import { useSendVerificationCode } from "./send-verification-code.mutation";
import { useResendCooldown } from "./use-resend-cooldown";
import {
  VERIFICATION_CODE_LENGTH,
  VerificationCodeField,
} from "./verification-code-field";
import { verifyEmailFormOptions } from "./verify-email-form.options";
import { useVerifyEmail } from "./verify-email.mutation";

/** Paces resends; Better Auth also limits sends to 3 a minute per client in production. */
const RESEND_COOLDOWN_MS = 60_000;

/** How long Better Auth accepts a code. A reload inside it sends no new one. */
const CODE_LIFETIME_MS = 5 * 60_000;

const CODE_FIELD_ID = "verification-code";

type VerifyEmailFormProps = {
  email: string;
};

/**
 * The emailed code. One is sent on arrival, and the form submits itself when
 * the sixth digit lands; the button stays for retrying after a failure.
 */
export function VerifyEmailForm({ email }: VerifyEmailFormProps) {
  const verify = useVerifyEmail();
  const { mutate: sendCode, isPending: isSending } = useSendVerificationCode();

  const { secondsLeft, start: startCooldown } =
    useResendCooldown(RESEND_COOLDOWN_MS);

  const form = useAppForm({
    ...verifyEmailFormOptions,
    onSubmit: async ({ value }) => {
      await verify.mutateAsync({ code: value.code, email });
    },
  });

  // The browser tab remembers when it last asked for a code, so reloading the
  // page, or React running this effect twice in development, emails only one.
  useEffect(() => {
    const sentAtKey = `verify-email-code-sent-at:${email}`;
    const sentAt = Number(sessionStorage.getItem(sentAtKey));

    if (Date.now() - sentAt < CODE_LIFETIME_MS) {
      return;
    }

    sessionStorage.setItem(sentAtKey, String(Date.now()));

    sendCode(email, {
      onError: () => sessionStorage.removeItem(sentAtKey),
      onSuccess: startCooldown,
    });
  }, [email, sendCode, startCooldown]);

  useDesktopAutoFocus(CODE_FIELD_ID);

  return (
    <form className="flex flex-col gap-5" noValidate onSubmit={handleSubmit}>
      <form.AppField
        name="code"
        children={(field) => {
          const isInvalid =
            field.state.meta.isTouched && !field.state.meta.isValid;

          return (
            <Field aria-invalid={isInvalid}>
              <FieldLabel htmlFor={CODE_FIELD_ID}>Verification code</FieldLabel>
              <VerificationCodeField
                code={field.state.value}
                id={CODE_FIELD_ID}
                isInvalid={isInvalid}
                onBlur={field.handleBlur}
                onCodeChange={(code) => {
                  field.handleChange(code);

                  if (code.length === VERIFICATION_CODE_LENGTH) {
                    void submitCode();
                  }
                }}
                readOnly={verify.isPending}
              />
              <FieldErrors meta={field.state.meta} />
            </Field>
          );
        }}
      />

      {verify.error ? (
        <FormAlert title={verify.error.message} tone="error" />
      ) : null}

      <form.AppForm>
        <form.SubmitButton className="w-full" size="lg">
          Verify email
        </form.SubmitButton>
      </form.AppForm>

      <p aria-live="polite" className="text-muted-foreground text-sm">
        {isSending
          ? "Sending the code…"
          : "The code expires in 5 minutes. Check your spam folder if it hasn’t arrived."}{" "}
        <button
          className={cn(
            authLinkClassName,
            "disabled:text-muted-foreground disabled:cursor-default disabled:font-normal disabled:no-underline"
          )}
          disabled={secondsLeft > 0 || isSending}
          onClick={resendCode}
          type="button"
        >
          {secondsLeft > 0 ? `Resend code in ${secondsLeft}s` : "Resend code"}
        </button>
      </p>
    </form>
  );

  function resendCode() {
    verify.reset();
    sendCode(email, { onSuccess: startCooldown });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    await submitCode();
  }

  async function submitCode() {
    try {
      await form.handleSubmit();
    } catch (submitError) {
      if (!(submitError instanceof ApiError)) {
        throw submitError;
      }

      // The alert says what went wrong. A refused code will not pass on a
      // second try, so the boxes are emptied for the next one; after a
      // network failure the code stays, ready to send again.
      if (submitError.status >= 400 && submitError.status < 500) {
        form.reset();
      }

      document.querySelector<HTMLElement>(`#${CODE_FIELD_ID}`)?.focus();
    }
  }
}
