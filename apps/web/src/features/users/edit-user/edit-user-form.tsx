import { ApiError } from "@roadvant/api-client";
import { Mail, User as UserIcon } from "lucide-react";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";

import { userFieldsSchema } from "../shared/user-fields-schema";
import { userRoleItems } from "../shared/user-role";
import type { User } from "../users.types";
import { editUserFormOptions } from "./edit-user-form.options";
import { useEditUser } from "./edit-user.mutation";

type EditUserFormProps = {
  user: User;
  onSaved: () => void;
};

export function EditUserForm({ user, onSaved }: EditUserFormProps) {
  const { mutateAsync, isPending } = useEditUser();

  const form = useAppForm({
    ...editUserFormOptions({
      email: user.email,
      name: user.name,
      role: user.role,
    }),
    onSubmit: async ({ value }) => {
      await mutateAsync({ body: userFieldsSchema.parse(value), id: user.id });

      onSaved();
    },
  });

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <FieldGroup>
        <form.AppField
          name="name"
          children={(field) => (
            <field.TextField
              label="Name"
              placeholder="Ada Lovelace"
              autoComplete="off"
              iconLeft={<UserIcon />}
            />
          )}
        />
        <form.AppField
          name="email"
          children={(field) => (
            <field.TextField
              label="Email"
              placeholder="you@example.com"
              type="email"
              autoComplete="off"
              iconLeft={<Mail />}
            />
          )}
        />
        <form.AppField
          name="role"
          children={(field) => (
            <field.SelectField
              label="Role"
              items={userRoleItems}
              description="Admins can manage other users."
            />
          )}
        />
      </FieldGroup>

      <DialogFooter>
        <DialogClose
          render={
            <Button variant="outline" disabled={isPending}>
              Cancel
            </Button>
          }
        />

        <form.AppForm>
          <form.SubmitButton requireDirty>Update</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    try {
      await form.handleSubmit();
    } catch (error) {
      // Mutation toasts own request errors; Form retains the failed draft.
      if (!(error instanceof ApiError)) {
        throw error;
      }
    }
  }
}
