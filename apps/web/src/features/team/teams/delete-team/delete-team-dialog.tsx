import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";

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

import { teamQueries } from "../../team.queries";
import { useDeleteTeam } from "./delete-team.mutation";

type DeleteTeamDialogProps = {
  organizationId: string;
  team: {
    id: string;
    name: string;
    memberCount: number;
    customerCount: number;
  };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
};

/** Teams are small, so one page of members covers everyone on this one. */
const MEMBERS_PAGE = { page: 1, pageSize: 100 };

export function DeleteTeamDialog({
  organizationId,
  team,
  open,
  onOpenChange,
  onDeleted,
}: DeleteTeamDialogProps) {
  const { isPending, mutate } = useDeleteTeam(organizationId);

  const { data: members } = useQuery({
    ...teamQueries.listMembersOfActiveOrg(organizationId, MEMBERS_PAGE),
    enabled: open,
  });

  // Team customers members whose only team this is will see nothing after.
  const strandedNames = (members?.data ?? [])
    .filter(
      (member) =>
        member.customerAccess === "teams" &&
        member.teams.length === 1 &&
        member.teams[0]?.id === team.id
    )
    .map((member) => member.user?.name ?? "A member");

  return (
    <AlertDialog onOpenChange={onOpenChange} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia tone="destructive">
            <Trash2 className="size-5" />
          </AlertDialogMedia>
          <AlertDialogTitle>Delete “{team.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            {team.memberCount} {team.memberCount === 1 ? "member" : "members"}{" "}
            and {team.customerCount}{" "}
            {team.customerCount === 1 ? "customer" : "customers"} leave the
            team. Loads and customers are not changed.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {strandedNames.length > 0 ? (
          <p className="bg-warning-soft text-warning-text rounded-lg px-3 py-2.5 text-xs leading-relaxed">
            {strandedNames.join(", ")}{" "}
            {strandedNames.length === 1 ? "is" : "are"} on no other team and
            will see no customers until added to one.
          </p>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={() =>
              mutate(team.id, {
                onSuccess: () => {
                  onOpenChange(false);
                  onDeleted();
                },
              })
            }
            type="button"
            variant="destructive"
          >
            Delete team
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
