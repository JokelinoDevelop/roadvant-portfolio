import { TriangleAlert } from "lucide-react";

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

import type { User } from "../users.types";
import { useDeleteUsers } from "./delete-users.mutation";

type DeleteUsersDialogProps = {
  users: User[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
};

export function DeleteUsersDialog({
  users,
  open,
  onOpenChange,
  onDeleted,
}: DeleteUsersDialogProps) {
  const { mutate, isPending } = useDeleteUsers();

  const [firstUser] = users;

  if (!firstUser) {
    return null;
  }

  const isSingleUser = users.length === 1;

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <TriangleAlert className="text-destructive" />
          </AlertDialogMedia>
          <AlertDialogTitle>
            {isSingleUser ? "Delete user?" : `Delete ${users.length} users?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isSingleUser
              ? `This permanently deletes ${firstUser.name || firstUser.email} and revokes their access. This action cannot be undone.`
              : `This permanently deletes the ${users.length} selected users and revokes their access. This action cannot be undone.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={isPending}
            onClick={handleDelete}
          >
            {isPending ? "Deleting..." : "Delete"}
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

  function handleDelete() {
    mutate(
      { userIds: users.map((user) => user.id) },
      {
        onSuccess: () => {
          onOpenChange(false);
          onDeleted?.();
        },
      }
    );
  }
}
