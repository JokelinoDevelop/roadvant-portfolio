import {
  Ban,
  KeyRound,
  Pencil,
  ShieldCheck,
  Trash2,
  UserRoundCog,
} from "lucide-react";

import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

import { BanUserDialog } from "../ban-user/ban-user-dialog";
import { UnbanUserDialog } from "../ban-user/unban-user-dialog";
import { DeleteUsersDialog } from "../delete-users/delete-users-dialog";
import { EditUserDialog } from "../edit-user/edit-user-dialog";
import { ImpersonateUserDialog } from "../impersonate-user/impersonate-user-dialog";
import { RequestResetPasswordDialog } from "../request-reset-password/request-reset-password-dialog";
import type { User } from "../users.types";

/** What a platform admin can do to a user; each opens its own dialog. */
export type UserAction =
  | "edit"
  | "resetPassword"
  | "impersonate"
  | "ban"
  | "unban"
  | "delete";

const noActions: UserAction[] = [];

type UserActionItemsProps = {
  user: User;
  onSelect: (action: UserAction) => void;
  /** Leaves out the actions already shown as buttons beside the menu. */
  omit?: UserAction[];
};

/** The actions as menu items, the destructive one last. */
export function UserActionItems({
  user,
  onSelect,
  omit = noActions,
}: UserActionItemsProps) {
  const shown = (action: UserAction) => !omit.includes(action);

  return (
    <>
      {shown("edit") ? (
        <DropdownMenuItem onClick={() => onSelect("edit")}>
          <Pencil aria-hidden="true" />
          Edit user
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem onClick={() => onSelect("resetPassword")}>
        <KeyRound aria-hidden="true" />
        Send password reset
      </DropdownMenuItem>
      {shown("impersonate") ? (
        <DropdownMenuItem onClick={() => onSelect("impersonate")}>
          <UserRoundCog aria-hidden="true" />
          Impersonate
        </DropdownMenuItem>
      ) : null}
      {user.banned ? (
        <DropdownMenuItem onClick={() => onSelect("unban")}>
          <ShieldCheck aria-hidden="true" />
          Unban user
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem onClick={() => onSelect("ban")}>
          <Ban aria-hidden="true" />
          Ban user
        </DropdownMenuItem>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onClick={() => onSelect("delete")}
        variant="destructive"
      >
        <Trash2 aria-hidden="true" />
        Delete user
      </DropdownMenuItem>
    </>
  );
}

type UserActionDialogsProps = {
  user: User;
  active: UserAction | null;
  onActiveChange: (action: UserAction | null) => void;
  /** After the user is deleted, e.g. to leave the page showing them. */
  onDeleted?: () => void;
};

/** The dialog for whichever action is open, if any. */
export function UserActionDialogs({
  user,
  active,
  onActiveChange,
  onDeleted,
}: UserActionDialogsProps) {
  function dialogProps(action: UserAction) {
    return {
      onOpenChange: (open: boolean) => onActiveChange(open ? action : null),
      open: active === action,
      user,
    };
  }

  return (
    <>
      <EditUserDialog {...dialogProps("edit")} />
      <RequestResetPasswordDialog {...dialogProps("resetPassword")} />
      <ImpersonateUserDialog {...dialogProps("impersonate")} />
      <BanUserDialog {...dialogProps("ban")} />
      <UnbanUserDialog {...dialogProps("unban")} />
      <DeleteUsersDialog
        onDeleted={onDeleted}
        onOpenChange={(open) => onActiveChange(open ? "delete" : null)}
        open={active === "delete"}
        users={[user]}
      />
    </>
  );
}
