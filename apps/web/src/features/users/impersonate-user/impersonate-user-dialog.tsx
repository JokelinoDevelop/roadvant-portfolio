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

import type { User } from "../users.types";
import { useImpersonateUser } from "./impersonate-user.mutation";

type ImpersonateUserDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  user: User;
};

export function ImpersonateUserDialog({
  user,
  open,
  onOpenChange,
}: ImpersonateUserDialogProps) {
  const { mutate, isPending } = useImpersonateUser();

  return (
    <AlertDialog onOpenChange={handleOpenChange} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Impersonate {user.name || user.email}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            You’ll be signed in as this user and see the app exactly as they do.
            Stop impersonating to return to your admin account.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction disabled={isPending} onClick={handleImpersonate}>
            {isPending ? "Starting..." : "Impersonate"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  function handleOpenChange(nextOpen: boolean) {
    if (isPending) {
      return;
    }

    onOpenChange(nextOpen);
  }

  function handleImpersonate() {
    mutate({ userId: user.id });
  }
}
