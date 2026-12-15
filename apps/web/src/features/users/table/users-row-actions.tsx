import { RowMoreMenu } from "@/components/table/row-more-menu";

import { UserActionItems } from "../user-actions/user-actions";
import type { User } from "../users.types";
import { useShowUserRowDialog } from "./users-row-dialogs";

type UsersRowActionsProps = {
  user: User;
};

/**
 * A user's actions behind the row's More. Each has its dialog, which the
 * table's `UsersRowDialogsProvider` holds.
 */
export function UsersRowActions({ user }: UsersRowActionsProps) {
  const showDialog = useShowUserRowDialog();

  return (
    <RowMoreMenu label={`More actions for ${user.name || user.email}`}>
      <UserActionItems
        onSelect={(action) => showDialog({ action, user })}
        user={user}
      />
    </RowMoreMenu>
  );
}
