import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { teamsQueries } from "@/features/team/teams/teams.queries";

import type { Customer } from "../customers.types";
import { useSetCustomerTeams } from "./set-customer-teams.mutation";

type EditCustomerTeamsDialogProps = {
  organizationId: string;
  customer: Customer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function EditCustomerTeamsDialog({
  organizationId,
  customer,
  open,
  onOpenChange,
}: EditCustomerTeamsDialogProps) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Teams for {customer.name}</DialogTitle>
          <DialogDescription>
            Members set to Team customers see this customer and its loads only
            when they are on one of its teams.
          </DialogDescription>
        </DialogHeader>
        <EditCustomerTeamsForm
          customer={customer}
          onDone={() => onOpenChange(false)}
          organizationId={organizationId}
        />
      </DialogContent>
    </Dialog>
  );
}

type EditCustomerTeamsFormProps = {
  organizationId: string;
  customer: Customer;
  onDone: () => void;
};

function EditCustomerTeamsForm({
  organizationId,
  customer,
  onDone,
}: EditCustomerTeamsFormProps) {
  const { data: teams } = useQuery(teamsQueries.list(organizationId));
  const { isPending, mutate } = useSetCustomerTeams(organizationId);

  const [selected, setSelected] = useState(
    () => new Set(customer.teams.map((team) => team.id))
  );

  function toggle(teamId: string, checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);

      if (checked) {
        next.add(teamId);
      } else {
        next.delete(teamId);
      }

      return next;
    });
  }

  return (
    <>
      {teams && teams.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          There are no teams yet. Create one on the People page.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {(teams ?? []).map((team) => {
            const id = `customer-team-${team.id}`;

            return (
              <li className="flex items-center gap-3 px-3 py-2.5" key={team.id}>
                <Checkbox
                  checked={selected.has(team.id)}
                  disabled={isPending}
                  id={id}
                  onCheckedChange={(checked) => toggle(team.id, checked)}
                />
                <label className="flex-1 text-sm" htmlFor={id}>
                  {team.name}
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <DialogFooter>
        <DialogClose
          render={
            <Button disabled={isPending} type="button" variant="outline">
              Cancel
            </Button>
          }
        />
        <Button
          disabled={isPending}
          onClick={() =>
            mutate(
              { customerId: customer.id, teamIds: [...selected] },
              { onSuccess: onDone }
            )
          }
          type="button"
        >
          Save
        </Button>
      </DialogFooter>
    </>
  );
}
