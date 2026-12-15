import type { ReactNode } from "react";

import { CommandMenuProvider } from "@/components/app/command-menu";
import { SidebarProvider } from "@/components/ui/sidebar";
import { CreateDeliveryProvider } from "@/features/deliveries/create-delivery/create-delivery-provider";

type AppShellProvidersProps = {
  organizationId: string | null;
  children: ReactNode;
};

/** The contexts `AppShell` provides to pages, without its session query. */
export function AppShellProviders({
  organizationId,
  children,
}: AppShellProvidersProps) {
  return (
    <CreateDeliveryProvider organizationId={organizationId}>
      <CommandMenuProvider destinations={[]} organizationId={organizationId}>
        <SidebarProvider>{children}</SidebarProvider>
      </CommandMenuProvider>
    </CreateDeliveryProvider>
  );
}
