import { QueryErrorResetBoundary } from "@tanstack/react-query";
import type * as React from "react";
import { Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar.tsx";
import {
  OrganizationPicker,
  OrganizationPickerError,
  OrganizationPickerSkeleton,
} from "@/features/organizations/organization-picker/organization-picker";
import { NavUser } from "@/routes/-components/nav-user";

import { NavMain } from "./nav-main";
import { NavUserSkeleton } from "./nav-user-skeleton";

type AppSidebarProps = React.ComponentProps<typeof Sidebar> & {
  showPlatformAdmin: boolean;
  organizationId: string | null | undefined;
};

/**
 * The organization switcher, the grouped navigation, and the account pinned
 * to the bottom. Search lives in the top bar.
 */
export function AppSidebar({
  showPlatformAdmin,
  organizationId,
  ...props
}: AppSidebarProps) {
  return (
    <Sidebar variant="sidebar" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <QueryErrorResetBoundary>
              {({ reset }) => (
                <ErrorBoundary
                  FallbackComponent={OrganizationPickerError}
                  onReset={reset}
                >
                  <Suspense fallback={<OrganizationPickerSkeleton />}>
                    <OrganizationPicker />
                  </Suspense>
                </ErrorBoundary>
              )}
            </QueryErrorResetBoundary>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain
          organizationId={organizationId}
          showPlatformAdmin={showPlatformAdmin}
        />
      </SidebarContent>
      <SidebarFooter>
        <Suspense fallback={<NavUserSkeleton />}>
          <NavUser />
        </Suspense>
      </SidebarFooter>
    </Sidebar>
  );
}
