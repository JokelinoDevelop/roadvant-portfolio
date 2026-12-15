import { TriangleAlert } from "lucide-react";

import { AppButton } from "@/components/app/app-button";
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

import { teamMemberRoleLabels } from "../members/team-member-role";
import type { TeamInvitation } from "../team.types";
import { useCancelInvitation } from "./cancel-invitation.mutation";

type CancelInvitationDialogProps = {
  invitation: TeamInvitation;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  organizationId: string;
};

export function CancelInvitationDialog({
  invitation,
  onOpenChange,
  open,
  organizationId,
}: CancelInvitationDialogProps) {
  const { isPending, mutate } = useCancelInvitation(organizationId);

  return (
    <AlertDialog onOpenChange={handleOpenChange} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <TriangleAlert aria-hidden="true" className="text-destructive" />
          </AlertDialogMedia>
          <AlertDialogTitle>Cancel invitation?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="text-foreground font-medium break-all">
              {invitation.email}
            </span>{" "}
            won&apos;t be able to join as{" "}
            {teamMemberRoleLabels[invitation.role]} with this invite. You can
            invite them again later if needed.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>
            Keep invitation
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={handleCancel}
            render={
              <AppButton isLoading={isPending} variant="destructive">
                {isPending ? "Canceling..." : "Cancel invitation"}
              </AppButton>
            }
            variant="destructive"
          >
            {isPending ? "Canceling..." : "Cancel invitation"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isPending) {
      return;
    }

    onOpenChange(nextOpen);
  }

  function handleCancel() {
    mutate(
      {
        email: invitation.email,
        invitationId: invitation.id,
      },
      { onSuccess: () => onOpenChange(false) }
    );
  }
}
