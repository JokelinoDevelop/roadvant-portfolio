import { ApiError } from "@roadvant/api-client";
import { ArrowRight } from "lucide-react";

import { useAppForm } from "@/components/form/hooks";
import { FieldGroup } from "@/components/ui/field";
import { PasswordLengthHint } from "@/features/auth/shared/password-length-hint";
import { useDesktopAutoFocus } from "@/features/auth/shared/use-desktop-auto-focus";

import { resetPasswordFormOptions } from "./reset-password-form.options";
import { useResetPassword } from "./reset-password.mutation";

type ResetPasswordFormProps = {
  token: string;
  onSuccess: () => void;
};

export function ResetPasswordForm({
  token,
  onSuccess,
}: ResetPasswordFormProps) {
  const { mutateAsync } = useResetPassword();

  const form = useAppForm({
    ...resetPasswordFormOptions,
    onSubmit: async ({ value }) => {
      await mutateAsync({
        newPassword: value.password,
        token,
      });

      onSuccess();
    },
  });

  useDesktopAutoFocus("password");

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
          name="password"
          children={(field) => (
            <field.PasswordField
              autoComplete="new-password"
              // Once the field shows its error, the error says the same thing.
              description={
                field.state.meta.isTouched &&
                !field.state.meta.isValid ? null : (
                  <PasswordLengthHint password={field.state.value} />
                )
              }
              id="password"
              label="New password"
              placeholder="Choose a new password"
            />
          )}
        />
      </FieldGroup>

      <form.AppForm>
        <form.SubmitButton className="w-full" size="lg">
          Save new password
          <ArrowRight data-icon="inline-end" />
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
