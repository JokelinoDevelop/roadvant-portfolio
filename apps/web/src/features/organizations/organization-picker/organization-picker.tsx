import { Link } from "@tanstack/react-router";
import {
  Building2Icon,
  ChevronsUpDownIcon,
  Loader2Icon,
  RotateCcw,
  Settings2Icon,
  TriangleAlert,
  UsersIcon,
} from "lucide-react";
import type { FallbackProps } from "react-error-boundary";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenuButton } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { useSetActiveOrganization } from "@/features/organizations/organization-picker/use-set-active-organization.mutation";
import { getInitials } from "@/utils/get-initials";

import { useActiveOrganization } from "./use-active-organization";

export function OrganizationPicker() {
  const { activeOrganization, activeOrganizationId, organizations } =
    useActiveOrganization();

  const { mutate: setActiveOrganization, isPending: isChanging } =
    useSetActiveOrganization();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton
            disabled={isChanging}
            size="workspace"
            data-organization-picker-trigger=""
          />
        }
      >
        <OrganizationAvatar
          logo={activeOrganization?.logo}
          name={activeOrganization?.name}
          size="brand"
        />

        <span className="text-foreground line-clamp-2 min-w-0 flex-1 leading-4 font-semibold wrap-anywhere">
          {activeOrganization?.name ?? "Select organization"}
        </span>

        {isChanging ? (
          <Loader2Icon className="text-muted-foreground size-3.5 shrink-0 animate-spin" />
        ) : (
          <ChevronsUpDownIcon className="text-muted-foreground size-3.5! shrink-0" />
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        className="w-64"
        side="bottom"
        align="start"
        sideOffset={6}
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>Organizations</DropdownMenuLabel>
        </DropdownMenuGroup>

        <DropdownMenuSeparator className="-mx-1.5 my-1.5" />

        {organizations.length > 0 ? (
          <DropdownMenuRadioGroup
            value={activeOrganizationId ?? ""}
            onValueChange={(organizationId) => {
              if (organizationId !== activeOrganizationId) {
                setActiveOrganization({ organizationId });
              }
            }}
          >
            {organizations.map((organization) => (
              <DropdownMenuRadioItem
                key={organization.id}
                value={organization.id}
                disabled={isChanging}
              >
                <OrganizationAvatar
                  logo={organization.logo}
                  name={organization.name}
                  size="sm"
                />

                <div className="grid min-w-0 text-left leading-tight">
                  <span className="truncate font-medium">
                    {organization.name}
                  </span>
                  <span className="text-muted-foreground truncate text-xs">
                    {organization.slug}
                  </span>
                </div>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        ) : (
          <DropdownMenuItem disabled>No organizations found.</DropdownMenuItem>
        )}

        {activeOrganization ? (
          <>
            <DropdownMenuSeparator className="-mx-1.5 my-1.5" />
            <DropdownMenuGroup>
              <DropdownMenuItem
                render={
                  <Link search={{ section: "organization" }} to="/settings" />
                }
              >
                <Settings2Icon aria-hidden="true" />
                Organization settings
              </DropdownMenuItem>
              <DropdownMenuItem render={<Link to="/team" />}>
                <UsersIcon aria-hidden="true" />
                Team members
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type OrganizationAvatarProps = {
  logo?: string | null;
  name?: string;
  /** `brand` is the sidebar's 32px mark on a navy gradient. */
  size?: "default" | "sm" | "brand";
};

function OrganizationAvatar({
  logo,
  name,
  size = "default",
}: OrganizationAvatarProps) {
  return (
    <Avatar
      shape={size === "brand" ? "brand" : "square"}
      size={size === "brand" ? "default" : size}
      tone="sidebar"
    >
      <AvatarImage alt={name ?? "Organization"} src={logo ?? undefined} />

      <AvatarFallback>
        {name ? getInitials(name) : <Building2Icon className="size-4" />}
      </AvatarFallback>
    </Avatar>
  );
}

export function OrganizationPickerSkeleton() {
  return (
    <SidebarMenuButton disabled size="compact">
      <Skeleton className="size-6 shrink-0" />
      <Skeleton className="h-4 w-28" />
    </SidebarMenuButton>
  );
}

export function OrganizationPickerError({
  error,
  resetErrorBoundary,
}: FallbackProps) {
  const message =
    error instanceof Error ? error.message : "An unexpected error occurred.";

  return (
    <div className="space-y-2">
      <SidebarMenuButton size="lg" disabled>
        <div className="bg-destructive/10 flex size-8 shrink-0 items-center justify-center rounded-lg">
          <TriangleAlert className="text-destructive size-4" />
        </div>

        <div className="grid flex-1 text-left text-sm leading-tight">
          <span className="truncate font-medium">
            Couldn’t load organizations
          </span>
          <span className="text-muted-foreground truncate text-xs">
            Something went wrong
          </span>
        </div>
      </SidebarMenuButton>

      {import.meta.env.DEV && (
        <p className="text-destructive px-2 font-mono text-xs wrap-break-word">
          {message}
        </p>
      )}

      <Button
        className="w-full"
        onClick={resetErrorBoundary}
        size="sm"
        variant="outline"
      >
        <RotateCcw />
        Try again
      </Button>
    </div>
  );
}
