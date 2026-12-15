import { ApiError } from "@roadvant/api-client";
import { MessageSquareWarning } from "lucide-react";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";

import type { User } from "../users.types";
import {
  banDurationItems,
  banDurationSeconds,
  banUserFormOptions,
} from "./ban-user-form.options";
import { useBanUser } from "./ban-user.mutation";

type BanUserFormProps = {
  onSuccess: () => void;
  user: User;
};

export function BanUserForm({ user, onSuccess }: BanUserFormProps) {
  const { mutateAsync, isPending } = useBanUser();

  const form = useAppForm({
    ...banUserFormOptions,
    onSubmit: async ({ value }) => {
      await mutateAsync({
        banExpiresIn: banDurationSeconds[value.duration],
        banReason: value.reason.trim() || undefined,
        name: user.name || user.email,
        userId: user.id,
      });

      onSuccess();
    },
  });

  return (
    <form className="space-y-6" onSubmit={handleSubmit}>
      <FieldGroup>
        <form.AppField
          name="reason"
          children={(field) => (
            <field.TextField
              autoComplete="off"
              iconLeft={<MessageSquareWarning />}
              label="Reason"
              placeholder="Reason for the ban (optional)"
            />
          )}
        />
        <form.AppField
          name="duration"
          children={(field) => (
            <field.SelectField
              description="A permanent ban lasts until you lift it; any other ends by itself."
              items={banDurationItems}
              label="Duration"
            />
          )}
        />
      </FieldGroup>

      <DialogFooter>
        <DialogClose
          render={
            <Button disabled={isPending} variant="outline">
              Cancel
            </Button>
          }
        />

        <form.AppForm>
          <form.SubmitButton variant="destructive">Ban user</form.SubmitButton>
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
