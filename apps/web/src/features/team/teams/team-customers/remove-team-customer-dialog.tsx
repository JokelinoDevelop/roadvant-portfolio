import { CircleMinus } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import type { TeamCustomer } from "../team-detail/team-detail.types";
import { useRemoveTeamCustomer } from "./remove-team-customer.mutation";

type RemoveTeamCustomerDialogProps = {
  organizationId: string;
  team: { id: string; name: string };
  customer: TeamCustomer;
  /** Members this team limits: the ones who can lose the customer. */
  limitedMemberCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Confirms taking a customer off a team that limits someone, and says who
 * still sees it through its other teams.
 */
export function RemoveTeamCustomerDialog({
  organizationId,
  team,
  customer,
  limitedMemberCount,
  open,
  onOpenChange,
}: RemoveTeamCustomerDialogProps) {
  const { isPending, mutate } = useRemoveTeamCustomer(organizationId);
  const otherTeams = customer.teams.filter(({ id }) => id !== team.id);

  return (
    <AlertDialog onOpenChange={onOpenChange} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia tone="destructive">
            <CircleMinus className="size-5" />
          </AlertDialogMedia>
          <AlertDialogTitle>
            Remove {customer.name} from “{team.name}”?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {limitedMemberCount === 1
              ? "1 member limited to this team stops"
              : `${limitedMemberCount} members limited to this team stop`}{" "}
            seeing this customer and its loads on their next request. The
            customer and its loads are not changed.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {otherTeams.length > 0 ? (
          <p className="bg-wash rounded-lg border px-3 py-2.5 text-xs leading-relaxed">
            It stays on {otherTeams.map(({ name }) => name).join(", ")}, so
            anyone also on{" "}
            {otherTeams.length === 1 ? "that team" : "those teams"} keeps it.
          </p>
        ) : (
          <p className="bg-warning-soft text-warning-text rounded-lg px-3 py-2.5 text-xs leading-relaxed">
            It is on no other team: only owners, managers and members set to All
            customers will see it.
          </p>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={() =>
              mutate(
                {
                  teamId: team.id,
                  customerId: customer.id,
                  name: customer.name,
                },
                { onSuccess: () => onOpenChange(false) }
              )
            }
            type="button"
            variant="destructive"
          >
            Remove from team
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
