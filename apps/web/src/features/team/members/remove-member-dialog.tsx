import { UserRoundX } from "lucide-react";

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

import type { TeamMember } from "../team.types";
import { MemberSummary } from "./member-summary";
import { useRemoveMember } from "./remove-member.mutation";

type RemoveMemberDialogProps = {
  member: TeamMember;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function RemoveMemberDialog({
  member,
  onOpenChange,
  open,
}: RemoveMemberDialogProps) {
  const { isPending, mutate } = useRemoveMember(member.organizationId);

  const firstName = member.user?.name.trim().split(/\s+/u)[0];

  const title = firstName
    ? `Remove ${firstName} from the organization?`
    : "Remove this member from the organization?";

  return (
    <AlertDialog onOpenChange={onOpenChange} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia tone="destructive">
            <UserRoundX className="size-5" />
          </AlertDialogMedia>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            They lose access to this organization right away. You can invite
            them again later.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {member.user ? <MemberSummary user={member.user} /> : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={handleRemove}
            type="button"
            variant="destructive"
          >
            Remove member
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  function handleRemove() {
    mutate(
      { memberId: member.id },
      {
        onSuccess: () => {
          onOpenChange(false);
        },
      }
    );
  }
}
