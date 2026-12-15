import { useQuery } from "@tanstack/react-query";
import { UserRoundMinus } from "lucide-react";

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
import type { TeamDetailMember } from "../team-detail/team-detail.types";
import { useRemoveTeamMember } from "./remove-team-member.mutation";

type RemoveTeamMemberDialogProps = {
  organizationId: string;
  team: { id: string; name: string };
  /** A member the team limits; others are removed without asking. */
  member: TeamDetailMember;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Teams are small, so one page of members covers everyone on this one. */
const MEMBERS_PAGE = { page: 1, pageSize: 100 };

/**
 * Confirms taking a member off the team when that changes what they see,
 * and says what they keep through their other teams.
 */
export function RemoveTeamMemberDialog({
  organizationId,
  team,
  member,
  open,
  onOpenChange,
}: RemoveTeamMemberDialogProps) {
  const { isPending, mutate } = useRemoveTeamMember(organizationId);

  const { data: members } = useQuery({
    ...teamQueries.listMembersOfActiveOrg(organizationId, MEMBERS_PAGE),
    enabled: open,
  });

  const otherTeams = members?.data
    .find(({ userId }) => userId === member.userId)
    ?.teams.filter(({ id }) => id !== team.id);

  return (
    <AlertDialog onOpenChange={onOpenChange} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia tone="destructive">
            <UserRoundMinus className="size-5" />
          </AlertDialogMedia>
          <AlertDialogTitle>
            Remove {member.name} from “{team.name}”?
          </AlertDialogTitle>
          <AlertDialogDescription>
            They stop seeing this team&apos;s customers and loads on their next
            request. Nothing is deleted.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {otherTeams?.length === 0 ? (
          <p className="bg-warning-soft text-warning-text rounded-lg px-3 py-2.5 text-xs leading-relaxed">
            {member.name} is on no other team and will see no customers until
            added to one.
          </p>
        ) : null}
        {otherTeams && otherTeams.length > 0 ? (
          <p className="bg-wash rounded-lg border px-3 py-2.5 text-xs leading-relaxed">
            They keep the customers of{" "}
            {otherTeams.map(({ name }) => name).join(", ")}.
          </p>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={() =>
              mutate(
                { teamId: team.id, userId: member.userId, name: member.name },
                { onSuccess: () => onOpenChange(false) }
              )
            }
            variant="destructive"
          >
            Remove from team
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
