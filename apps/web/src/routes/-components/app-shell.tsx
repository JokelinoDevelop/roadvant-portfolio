import { useSuspenseQuery } from "@tanstack/react-query";
import type React from "react";

import { CommandMenuProvider } from "@/components/app/command-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { authQueries } from "@/features/auth/auth.queries";
import { isPlatformAdmin } from "@/features/auth/shared/platform-admin";
import { CreateDeliveryProvider } from "@/features/deliveries/create-delivery/create-delivery-provider";
import { OrganizationDeletionBanner } from "@/features/organizations/deletion/organization-deletion-banner";
import { ImpersonationBanner } from "@/features/users/impersonate-user/impersonation-banner";
import { AppSidebar } from "@/routes/-components/app-sidebar.tsx";

import {
  dispatchNavigation,
  insightsNavigation,
  platformAdminNavigation,
  recordsNavigation,
  workspaceNavigation,
} from "./app-navigation";
import { GlobalShortcuts } from "./global-shortcuts";

type AppShellProps = {
  children: React.ReactNode;
};

/**
 * A warm grey canvas with the sidebar flush on the left. Pages render their
 * own top bar inside the main area, which scrolls as a whole under a
 * floating scrollbar: a page that starts to scroll keeps its width.
 */
export function AppShell({ children }: AppShellProps) {
  const { data: session } = useSuspenseQuery({
    ...authQueries.session(),
    select: (value) => value.data,
  });

  const organizationId = session?.session.activeOrganizationId;
  const showPlatformAdmin = isPlatformAdmin(session?.user.role);

  const destinations = [
    ...dispatchNavigation,
    ...recordsNavigation,
    ...insightsNavigation,
    ...workspaceNavigation,
    ...(showPlatformAdmin ? platformAdminNavigation : []),
  ];

  return (
    <CreateDeliveryProvider organizationId={organizationId}>
      <CommandMenuProvider
        destinations={destinations}
        organizationId={organizationId}
      >
        <GlobalShortcuts />
        <SidebarProvider>
          <a
            className="bg-background focus-visible:ring-ring sr-only z-50 rounded-md p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus-visible:ring-2"
            href="#main-content"
          >
            Skip to content
          </a>
          <AppSidebar
            organizationId={organizationId}
            showPlatformAdmin={showPlatformAdmin}
          />
          <SidebarInset>
            <ImpersonationBanner />
            {organizationId ? <OrganizationDeletionBanner /> : null}
            <ScrollArea
              // The area a change of page animates (styles.css).
              className="flex-1 [view-transition-name:page]"
              id="main-content"
              // A page taller than the window keeps its height, so its
              // top bar has the whole page to stay stuck within.
              viewportClassName="flex flex-col *:shrink-0"
            >
              {children}
            </ScrollArea>
          </SidebarInset>
        </SidebarProvider>
      </CommandMenuProvider>
    </CreateDeliveryProvider>
  );
}
