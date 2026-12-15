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
import { useUnbanUser } from "./unban-user.mutation";

type UnbanUserDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  user: User;
};

export function UnbanUserDialog({
  user,
  open,
  onOpenChange,
}: UnbanUserDialogProps) {
  const { mutate, isPending } = useUnbanUser();

  return (
    <AlertDialog onOpenChange={handleOpenChange} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Unban {user.name || user.email}?</AlertDialogTitle>
          <AlertDialogDescription>
            This restores the user’s access immediately.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction disabled={isPending} onClick={handleUnban}>
            {isPending ? "Unbanning..." : "Unban"}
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

  function handleUnban() {
    mutate(
      { name: user.name || user.email, userId: user.id },
      { onSuccess: () => onOpenChange(false) }
    );
  }
}
