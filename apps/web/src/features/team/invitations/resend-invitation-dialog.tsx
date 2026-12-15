import { MailPlus } from "lucide-react";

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
import { useResendInvitation } from "./resend-invitation.mutation";

type ResendInvitationDialogProps = {
  expired: boolean;
  invitation: TeamInvitation;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  organizationId: string;
};

export function ResendInvitationDialog({
  expired,
  invitation,
  onOpenChange,
  open,
  organizationId,
}: ResendInvitationDialogProps) {
  const { isPending, mutate } = useResendInvitation(organizationId);

  return (
    <AlertDialog onOpenChange={handleOpenChange} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <MailPlus aria-hidden="true" />
          </AlertDialogMedia>
          <AlertDialogTitle>Resend invitation?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="text-foreground font-medium break-all">
              {invitation.email}
            </span>{" "}
            will receive a new invitation email as{" "}
            {teamMemberRoleLabels[invitation.role]}.{" "}
            {expired
              ? "This creates a fresh expiration window and any older email for this invite stops working."
              : "The expiration timer restarts and any older email for this invite stops working."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={handleResend}
            render={
              <AppButton isLoading={isPending}>
                {isPending ? "Resending..." : "Resend"}
              </AppButton>
            }
          >
            {isPending ? "Resending..." : "Resend"}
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

  function handleResend() {
    mutate(
      { invitationId: invitation.id },
      { onSuccess: () => onOpenChange(false) }
    );
  }
}
