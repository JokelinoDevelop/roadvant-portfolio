import { useCallback, useRef, useState } from "react";

export type GuardedCloseResult = "blocked" | "closed" | "dirty";

export type GuardedClose = {
  /** True while a save is in flight; the surface must not close. */
  isPending: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onPendingChange: (pending: boolean) => void;
  /**
   * Closes when that is allowed, and otherwise reports why not:
   * `blocked` while a save is in flight, `dirty` when unsaved edits need
   * confirming. The caller owns the confirmation, because only it knows what
   * the surface calls those edits.
   */
  requestClose: () => GuardedCloseResult;
  /** Clears both guards once the close animation has finished. */
  reset: () => void;
};

/**
 * The close guard every dialog and sheet in an editing surface needs: never
 * close mid-save, and never throw away edits silently.
 *
 * `reset` exists because Base UI unmounts a popup's content before its exit
 * transition ends. Clearing the guards in `onOpenChange` instead would leave
 * the surface behind the dialog greyed out until something re-rendered it.
 */
export function useGuardedClose(): GuardedClose {
  const dirty = useRef(false);
  const pending = useRef(false);
  const [isPending, setIsPending] = useState(false);

  const onPendingChange = useCallback((nextPending: boolean) => {
    pending.current = nextPending;
    setIsPending(nextPending);
  }, []);

  const onDirtyChange = useCallback((nextDirty: boolean) => {
    dirty.current = nextDirty;
  }, []);

  const requestClose = useCallback((): GuardedCloseResult => {
    if (pending.current) {
      return "blocked";
    }
    return dirty.current ? "dirty" : "closed";
  }, []);

  const reset = useCallback(() => {
    dirty.current = false;
    pending.current = false;
    setIsPending(false);
  }, []);

  return { isPending, onDirtyChange, onPendingChange, requestClose, reset };
}
