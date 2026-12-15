import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import { useDialogState } from "@/components/app/use-dialog-state";

import { UserActionDialogs } from "../user-actions/user-actions";
import type { UserAction } from "../user-actions/user-actions";
import type { User } from "../users.types";

type OpenRowDialog = { user: User; action: UserAction };

const ShowUserRowDialogContext = createContext<
  ((opened: OpenRowDialog) => void) | null
>(null);

type UsersRowDialogsProviderProps = { children: ReactNode };

/**
 * Holds the dialogs the table's rows open. They live beside the table, not in
 * the row: a save can take the row out of the open view (banned, deleted, or
 * edited out of the search), and a dialog in that row would vanish with it
 * instead of closing.
 */
export function UsersRowDialogsProvider({
  children,
}: UsersRowDialogsProviderProps) {
  // The user stays after closing, so the dialog can animate out.
  const { hide, open, payload, show } = useDialogState<OpenRowDialog>();

  return (
    <ShowUserRowDialogContext value={show}>
      {children}
      {payload ? (
        <UserActionDialogs
          active={open ? payload.action : null}
          onActiveChange={(action) => {
            if (action === null) {
              hide();
            }
          }}
          user={payload.user}
        />
      ) : null}
    </ShowUserRowDialogContext>
  );
}

/** Opens one of a row's dialogs for its user. */
export function useShowUserRowDialog() {
  const show = useContext(ShowUserRowDialogContext);

  if (!show) {
    throw new Error(
      "useShowUserRowDialog needs a UsersRowDialogsProvider above it."
    );
  }

  return show;
}
