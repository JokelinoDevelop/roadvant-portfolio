import { ApiError } from "@roadvant/api-client";
import { Plus } from "lucide-react";
import { useState } from "react";
import type { FormEvent, ReactElement } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import {
  teamNameFormOptions,
  teamNameSchema,
} from "../shared/team-name-form.options";
import { useCreateTeam } from "./create-team.mutation";

type CreateTeamDialogProps = {
  organizationId: string;
} & (
  | { trigger?: ReactElement; open?: never; onOpenChange?: never }
  /**
   * Opened from a control that creating the team removes, such as an empty
   * state: the dialog then lives outside it and outlasts it.
   */
  | { trigger?: never; open: boolean; onOpenChange: (open: boolean) => void }
);

export function CreateTeamDialog({
  organizationId,
  trigger,
  open: controlledOpen,
  onOpenChange,
}: CreateTeamDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : uncontrolledOpen;
  const setOpen = onOpenChange ?? setUncontrolledOpen;
  const { isPending, mutateAsync } = useCreateTeam(organizationId);

  const form = useAppForm({
    ...teamNameFormOptions(""),
    onSubmit: async ({ value }) => {
      await mutateAsync(teamNameSchema.parse(value));
      setOpen(false);
    },
  });

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      {controlled ? null : (
        <DialogTrigger
          render={
            trigger ?? (
              <Button>
                <Plus aria-hidden="true" />
                New team
              </Button>
            )
          }
        />
      )}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New team</DialogTitle>
          <DialogDescription>
            Group people who work the same customers. Add members and customers
            once it exists.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-5" onSubmit={handleSubmit}>
          <form.AppField
            name="name"
            children={(field) => (
              <field.TextField
                autoFocus
                label="Team name"
                placeholder="e.g. Retail desk"
              />
            )}
          />
          <DialogFooter>
            <DialogClose
              render={
                <Button disabled={isPending} type="button" variant="outline">
                  Cancel
                </Button>
              }
            />
            <form.AppForm>
              <form.SubmitButton>Create team</form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );

  function handleOpenChange(nextOpen: boolean) {
    if (isPending) {
      return;
    }

    // Reset on open, so the closing dialog keeps its text while it animates out.
    if (nextOpen) {
      form.reset();
    }

    setOpen(nextOpen);
  }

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
