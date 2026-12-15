import { ApiError } from "@roadvant/api-client";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { useAppForm } from "@/components/form/hooks";
import { FieldGroup } from "@/components/ui/field";
import {
  AuthFootnote,
  authLinkClassName,
} from "@/features/auth/auth-split-layout";
import { useDesktopAutoFocus } from "@/features/auth/shared/use-desktop-auto-focus";

import { forgotPasswordFormOptions } from "./forgot-password-form.options";
import type { ForgotPasswordFormValue } from "./forgot-password-form.options";
import { useForgotPassword } from "./forgot-password-mutation";

type ForgotPasswordFormProps = {
  /** What was already typed on the sign-in page. */
  initialEmail?: string;
  onSuccess: (value: ForgotPasswordFormValue) => void;
};

export function ForgotPasswordForm({
  initialEmail = "",
  onSuccess,
}: ForgotPasswordFormProps) {
  const { mutateAsync } = useForgotPassword();

  const form = useAppForm({
    ...forgotPasswordFormOptions,
    defaultValues: { email: initialEmail },
    onSubmit: async ({ value }) => {
      await mutateAsync(value);

      onSuccess({
        email: value.email,
      });
    },
  });

  useDesktopAutoFocus("email");

  return (
    <form
      // The field shows its own error; the browser's bubble would cover it.
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        e.stopPropagation();

        try {
          await form.handleSubmit();
        } catch (error) {
          // Mutation toasts own request errors; Form retains the failed draft.
          if (!(error instanceof ApiError)) {
            throw error;
          }
        }
      }}
      className="flex flex-col gap-5"
    >
      <FieldGroup>
        <form.AppField
          name="email"
          children={(field) => (
            <field.TextField
              autoComplete="email"
              id="email"
              label="Email"
              placeholder="you@company.com"
              type="email"
            />
          )}
        />
      </FieldGroup>

      <form.AppForm>
        <form.SubmitButton className="w-full" size="lg">
          Send reset link
          <ArrowRight data-icon="inline-end" />
        </form.SubmitButton>
      </form.AppForm>

      <AuthFootnote>
        Remembered it?{" "}
        <Link className={authLinkClassName} to="/">
          Sign in
        </Link>
      </AuthFootnote>
    </form>
  );
}
