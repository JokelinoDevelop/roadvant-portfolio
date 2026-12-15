import { useState } from "react";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { FieldError } from "@/components/ui/field";

import { SettingsFormActions } from "../shared/settings-form-actions";
import { changePasswordFormOptions } from "./change-password-form.options";
import {
  IncorrectCurrentPasswordError,
  useChangePassword,
} from "./change-password.mutation";

/** Current password, a new one twice, and whether to sign out other devices. */
export function ChangePasswordForm() {
  const { mutateAsync } = useChangePassword();
  const [wrongCurrentPassword, setWrongCurrentPassword] = useState(false);

  const form = useAppForm({
    ...changePasswordFormOptions,
    onSubmit: async ({ value, formApi }) => {
      try {
        await mutateAsync(value);
        formApi.reset();
      } catch (error) {
        // The mutation toasts every other failure; the form keeps the draft.
        setWrongCurrentPassword(error instanceof IncorrectCurrentPasswordError);
      }
    },
  });

  return (
    <form className="grid gap-5" onSubmit={handleSubmit}>
      <div className="grid items-start gap-x-3 gap-y-5 md:grid-cols-3">
        <form.AppField
          listeners={{ onChange: () => setWrongCurrentPassword(false) }}
          name="currentPassword"
          children={(field) => (
            <div className="grid gap-1">
              <field.PasswordField
                autoComplete="current-password"
                label="Current password"
              />
              {wrongCurrentPassword ? (
                <FieldError>Your current password is incorrect.</FieldError>
              ) : null}
            </div>
          )}
        />
        <form.AppField
          name="newPassword"
          children={(field) => (
            <field.PasswordField
              autoComplete="new-password"
              description="At least 12 characters."
              label="New password"
            />
          )}
        />
        <form.AppField
          name="confirmPassword"
          children={(field) => (
            <field.PasswordField
              autoComplete="new-password"
              label="Confirm new password"
            />
          )}
        />
      </div>
      <form.AppField
        name="revokeOtherSessions"
        children={(field) => (
          <field.SwitchField
            description="Recommended if you think someone else knows your password."
            label="Sign out of all other devices"
          />
        )}
      />
      <form.AppForm>
        <SettingsFormActions submitLabel="Change password" />
      </form.AppForm>
    </form>
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    void form.handleSubmit();
  }
}
