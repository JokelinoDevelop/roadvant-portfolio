import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";

import type { CommandMenuDestination } from "@/components/app/command-menu";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar.tsx";
import { deliveriesQueries } from "@/features/deliveries/deliveries.queries";
import { attentionViewParams } from "@/features/deliveries/shared/delivery-list-views";
import { useChangeCount } from "@/hooks/use-change-count";
import { cn } from "@/lib/utils";

import {
  dispatchNavigation,
  insightsNavigation,
  platformAdminNavigation,
  recordsNavigation,
  workspaceNavigation,
} from "./app-navigation";

type NavMainProps = {
  showPlatformAdmin: boolean;
  organizationId: string | null | undefined;
};

/** The sidebar's groups: Operations, Insights, Workspace and, for admins, Platform admin. */
export function NavMain({ showPlatformAdmin, organizationId }: NavMainProps) {
  return (
    <>
      <SidebarGroup>
        <SidebarGroupLabel>Operations</SidebarGroupLabel>
        <SidebarMenu>
          {dispatchNavigation.map((item) => (
            <DispatchBoardItem
              item={item}
              key={item.label}
              organizationId={organizationId}
            />
          ))}
        </SidebarMenu>
        <NavItems items={recordsNavigation} />
      </SidebarGroup>
      <SidebarGroup>
        <SidebarGroupLabel>Insights</SidebarGroupLabel>
        <NavItems items={insightsNavigation} />
      </SidebarGroup>
      <SidebarGroup>
        <SidebarGroupLabel>Workspace</SidebarGroupLabel>
        <NavItems items={workspaceNavigation} />
      </SidebarGroup>
      {showPlatformAdmin ? (
        <SidebarGroup>
          {/* Marked so these platform-wide pages never pass for the
              active organization's own. */}
          <SidebarGroupLabel>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck aria-hidden="true" className="size-3" />
              Platform admin
            </span>
          </SidebarGroupLabel>
          <NavItems items={platformAdminNavigation} />
        </SidebarGroup>
      ) : null}
    </>
  );
}

type NavItemsProps = { items: CommandMenuDestination[] };

function NavItems({ items }: NavItemsProps) {
  return (
    <SidebarMenu>
      {items.map((item) => (
        <SidebarMenuItem key={item.label}>
          <SidebarMenuButton
            render={<Link activeProps={{ "data-active": "" }} to={item.to} />}
            tooltip={item.label}
          >
            {item.icon}
            <span>{item.label}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

type DispatchBoardItemProps = {
  item: CommandMenuDestination;
  organizationId: string | null | undefined;
};

/**
 * The dispatch board, selected on the board and on a load's page, with how
 * many loads need attention as a red pill while any do.
 */
function DispatchBoardItem({ item, organizationId }: DispatchBoardItemProps) {
  const { pathname } = useLocation();
  const active = pathname.startsWith("/deliveries");

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        render={<Link data-active={active ? "" : undefined} to={item.to} />}
        tooltip={item.label}
      >
        {item.icon}
        <span>{item.label}</span>
        {organizationId ? (
          <NeedsAttentionCount organizationId={organizationId} />
        ) : null}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

type NeedsAttentionCountProps = { organizationId: string };

function NeedsAttentionCount({ organizationId }: NeedsAttentionCountProps) {
  const { data } = useQuery(
    deliveriesQueries.list(organizationId, attentionViewParams)
  );

  const count = data?.meta.attentionCount;
  // A count that moves while the page is open pops once, so it is noticed.
  const changes = useChangeCount(count);

  if (!count) {
    return null;
  }

  return (
    <span
      className={cn(
        "bg-destructive-soft text-destructive-ink text-caps ml-auto rounded-full px-1.75 py-px font-semibold tabular-nums",
        changes > 0 && "motion-safe:animate-pop"
      )}
      key={changes}
    >
      {count}
      <span className="sr-only">
        {count === 1 ? " load needs" : " loads need"} attention
      </span>
    </span>
  );
}
