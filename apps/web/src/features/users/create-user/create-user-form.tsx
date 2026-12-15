import { ApiError } from "@roadvant/api-client";
import { Mail, User as UserIcon } from "lucide-react";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";

import { userRoleItems } from "../shared/user-role";
import { createUserFormOptions } from "./create-user-form.options";
import { useCreateUser } from "./create-user.mutation";

type CreateUserFormProps = {
  onSuccess: () => void;
};

export function CreateUserForm({ onSuccess }: CreateUserFormProps) {
  const { mutateAsync, isPending } = useCreateUser();

  const form = useAppForm({
    ...createUserFormOptions,
    onSubmit: async ({ value }) => {
      await mutateAsync(value);

      onSuccess();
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
          <form.SubmitButton>Create</form.SubmitButton>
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
