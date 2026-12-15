import { ApiError } from "@roadvant/api-client";
import type { FormEvent } from "react";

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
} from "@/components/ui/dialog";

import {
  teamNameFormOptions,
  teamNameSchema,
} from "../shared/team-name-form.options";
import { useRenameTeam } from "./rename-team.mutation";

type RenameTeamDialogProps = {
  organizationId: string;
  team: { id: string; name: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function RenameTeamDialog({
  organizationId,
  team,
  open,
  onOpenChange,
}: RenameTeamDialogProps) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Rename team</DialogTitle>
          <DialogDescription>
            Customers and members show the new name everywhere.
          </DialogDescription>
        </DialogHeader>
        <RenameTeamForm
          onDone={() => onOpenChange(false)}
          organizationId={organizationId}
          team={team}
        />
      </DialogContent>
    </Dialog>
  );
}

type RenameTeamFormProps = {
  organizationId: string;
  team: { id: string; name: string };
  onDone: () => void;
};

function RenameTeamForm({ organizationId, team, onDone }: RenameTeamFormProps) {
  const { isPending, mutateAsync } = useRenameTeam(organizationId);

  const form = useAppForm({
    ...teamNameFormOptions(team.name),
    onSubmit: async ({ value }) => {
      await mutateAsync({
        teamId: team.id,
        name: teamNameSchema.parse(value).name,
      });

      onDone();
    },
  });

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <form.AppField
        name="name"
        children={(field) => <field.TextField autoFocus label="Team name" />}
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
          <form.SubmitButton>Save</form.SubmitButton>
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
      if (!(error instanceof ApiError)) {
        throw error;
      }
    }
  }
}
