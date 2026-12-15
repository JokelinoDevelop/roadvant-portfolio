import type { LinkProps } from "@tanstack/react-router";
import { Search } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useHotkey } from "@/hooks/use-hotkey";

import { CommandMenuContent } from "./command-menu-content";

export type CommandMenuDestination = {
  label: string;
  to: LinkProps["to"];
  icon: ReactNode;
};

/** A command the current page offers, e.g. an action on the previewed delivery. */
export type CommandMenuAction = {
  id: string;
  label: string;
  icon: ReactNode;
  onSelect: () => void;
};

const OpenCommandMenuContext = createContext<(() => void) | null>(null);

const SetCommandMenuActionsContext = createContext<
  (actions: CommandMenuAction[]) => void
>(() => undefined);

type CommandMenuProviderProps = {
  organizationId: string | null | undefined;
  destinations: CommandMenuDestination[];
  children: ReactNode;
};

/** Owns the ⌘K menu and its shortcut for everything inside the app shell. */
export function CommandMenuProvider({
  organizationId,
  destinations,
  children,
}: CommandMenuProviderProps) {
  const [open, setOpen] = useState(false);
  const [pageActions, setPageActions] = useState<CommandMenuAction[]>([]);
  const openCommandMenu = useCallback(() => setOpen(true), []);

  useHotkey("k", () => setOpen((wasOpen) => !wasOpen), { mod: true });

  return (
    <OpenCommandMenuContext value={openCommandMenu}>
      <SetCommandMenuActionsContext value={setPageActions}>
        {children}
      </SetCommandMenuActionsContext>
      <Dialog onOpenChange={setOpen} open={open}>
        <DialogContent
          className="top-24 translate-y-0 overflow-hidden sm:max-w-[600px]"
          layout="flush"
          showCloseButton={false}
        >
          <DialogTitle className="sr-only">Search or run a command</DialogTitle>
          <DialogDescription className="sr-only">
            Find deliveries by load number or driver, or go to a page.
          </DialogDescription>
          <CommandMenuContent
            actions={pageActions}
            destinations={destinations}
            onDone={() => setOpen(false)}
            organizationId={organizationId}
          />
        </DialogContent>
      </Dialog>
    </OpenCommandMenuContext>
  );
}

export function useOpenCommandMenu() {
  const openCommandMenu = useContext(OpenCommandMenuContext);

  if (!openCommandMenu) {
    throw new Error(
      "useOpenCommandMenu must be used inside CommandMenuProvider"
    );
  }

  return openCommandMenu;
}

/** The top bar's ⌘K entry point on phones, where the sidebar is hidden. */
export function CommandMenuTrigger({ className }: { className?: string }) {
  const openCommandMenu = useOpenCommandMenu();

  return (
    <Button
      aria-label="Search or run a command"
      className={className}
      onClick={openCommandMenu}
      size="icon-sm"
      variant="ghost"
    >
      <Search aria-hidden="true" />
    </Button>
  );
}

/**
 * Offers `actions` in the ⌘K menu while the calling page is mounted. Pass a
 * memoized array; each new array replaces the page's previous actions.
 */
export function useCommandMenuActions(actions: CommandMenuAction[]) {
  const setActions = useContext(SetCommandMenuActionsContext);

  useEffect(() => {
    setActions(actions);

    return () => setActions([]);
  }, [actions, setActions]);
}
