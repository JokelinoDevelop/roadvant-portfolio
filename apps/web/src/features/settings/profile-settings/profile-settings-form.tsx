import { ApiError } from "@roadvant/api-client";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { SettingsFormActions } from "../shared/settings-form-actions";
import { profileSettingsFormOptions } from "./profile-settings-form.options";
import { useUpdateProfile } from "./update-profile.mutation";

type ProfileSettingsFormProps = {
  name: string;
  email: string;
};

export function ProfileSettingsForm({ name, email }: ProfileSettingsFormProps) {
  const { mutateAsync } = useUpdateProfile();

  const form = useAppForm({
    ...profileSettingsFormOptions({ name }),
    onSubmit: async ({ value, formApi }) => {
      const values = { name: value.name.trim() };

      await mutateAsync(values);
      formApi.reset(values);
    },
  });

  return (
    <form className="grid gap-5" onSubmit={handleSubmit}>
      <div className="grid items-start gap-x-3 gap-y-5 sm:grid-cols-2">
        <form.AppField
          name="name"
          children={(field) => (
            <field.TextField
              autoComplete="name"
              id="profile-name"
              label="Name"
            />
          )}
        />
        <Field>
          <FieldLabel htmlFor="profile-email">Email</FieldLabel>
          <Input id="profile-email" readOnly value={email} />
          <FieldDescription>Sign-in address, read-only.</FieldDescription>
        </Field>
      </div>
      <form.AppForm>
        <SettingsFormActions submitLabel="Save profile" />
      </form.AppForm>
    </form>
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    try {
      await form.handleSubmit();
    } catch (error) {
      // The mutation toasts request errors; the form keeps the draft.
      if (!(error instanceof ApiError)) {
        throw error;
      }
    }
  }
}
