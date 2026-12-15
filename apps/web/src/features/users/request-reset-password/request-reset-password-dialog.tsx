import { AppButton } from "@/components/app/app-button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useForgotPassword } from "@/features/auth/forgot-password/forgot-password-mutation";

import type { User } from "../users.types";

type RequestResetPasswordDialogProps = {
  user: User;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function RequestResetPasswordDialog({
  user,
  open,
  onOpenChange,
}: RequestResetPasswordDialogProps) {
  const { mutate, isPending } = useForgotPassword();

  return (
    <AlertDialog onOpenChange={handleOpenChange} open={open}>
      <AlertDialogContent className="min-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Send password reset email?</AlertDialogTitle>
          <AlertDialogDescription>
            The user with email{" "}
            <span className="text-foreground font-medium">{user.email}</span>{" "}
            will receive an email with instructions to reset their password.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleSendMail}
            render={
              <AppButton isLoading={isPending}>
                {isPending ? "Sending..." : "Send email"}
              </AppButton>
            }
          >
            {isPending ? "Sending..." : "Send email"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  function handleOpenChange(nextOpen: boolean) {
    onOpenChange(nextOpen);
  }

  function handleSendMail() {
    mutate({ email: user.email }, { onSuccess: () => onOpenChange(false) });
  }
}
