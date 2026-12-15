import type { ReactElement, ReactNode } from "react";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { NotificationBell } from "@/features/notifications/notification-bell";

import { AppBreadcrumbs } from "./app-breadcrumbs";
import { CommandMenuTrigger } from "./command-menu";
import { HelpMenu } from "./help-menu";
import { TopBarSearch } from "./top-bar-search";

type TopBarProps = {
  /** Replaces the last breadcrumb, e.g. a load number on its own page. */
  current?: ReactNode;
  /** Link crumbs before the current page; see AppBreadcrumbs. */
  parent?: ReactElement | ReactElement[];
  /** The page's primary action, right-aligned. */
  actions?: ReactNode;
};

/**
 * Every page's header: nested breadcrumbs, then search, the inbox bell, help
 * and the page's primary action, which drops to its own row on a phone. Opaque on the canvas colour, so content
 * scrolling under it never shows through.
 */
export function TopBar({ current, parent, actions }: TopBarProps) {
  return (
    <header className="bg-muted sticky top-0 z-20 flex min-h-[54px] shrink-0 flex-wrap items-center gap-x-2.5 gap-y-2 border-b px-4 py-2 [view-transition-name:top-bar] md:flex-nowrap md:px-6">
      <SidebarTrigger className="-ml-1.5 lg:hidden" />
      <AppBreadcrumbs current={current} parent={parent} />
      <div className="ml-auto flex shrink-0 items-center justify-end gap-1.5 md:min-w-0 md:flex-1 md:shrink">
        <TopBarSearch className="hidden md:flex" />
        <CommandMenuTrigger className="md:hidden" />
        <NotificationBell />
        <HelpMenu />
      </div>
      {actions ? (
        // A phone has no room beside the title: the actions take a row.
        <div className="flex items-center justify-end gap-2 max-md:w-full md:ml-1.5">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
