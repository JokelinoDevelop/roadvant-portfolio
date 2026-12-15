import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  KeyRound,
  Loader2,
  LogOutIcon,
  ChevronsUpDown,
  UserRound,
} from "lucide-react";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar.tsx";
import { authQueries } from "@/features/auth/auth.queries";
import { useSignOut } from "@/features/auth/sign-out/sign-out.mutation";
import { ThemeToggle } from "@/lib/theme/theme-toggle";
import { getInitials } from "@/utils/get-initials.ts";

/**
 * The signed-in person as one compact row; its menu holds what belongs to the
 * account — profile, security, theme and signing out.
 */
export function NavUser() {
  const { data } = useSuspenseQuery({
    ...authQueries.session(),
    select: (value) => value.data,
  });

  const { mutate, isPending } = useSignOut();
  const { isMobile } = useSidebar();

  const name = data?.user.name;
  const email = data?.user.email;
  const image = data?.user.image;

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                aria-label={`Account menu for ${name ?? "you"}`}
                className="group/user"
                size="compact"
              />
            }
          >
            <AccountAvatar image={image} name={name} size="sm" />
            <span className="text-foreground min-w-0 flex-1 truncate font-medium">
              {name}
            </span>
            <ChevronsUpDown
              aria-hidden="true"
              className="text-muted-foreground size-3.5!"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="w-(--anchor-width) min-w-60"
            side={isMobile ? "bottom" : "top"}
            sideOffset={6}
          >
            <div className="flex items-center gap-2.5 px-1.5 pt-1.5 pb-2">
              <AccountAvatar image={image} name={name} />
              <div className="grid min-w-0 flex-1 leading-tight">
                <span className="truncate text-sm font-medium">{name}</span>
                <span className="text-muted-foreground truncate text-xs">
                  {email}
                </span>
              </div>
            </div>
            <DropdownMenuSeparator className="-mx-1 my-1" />
            <DropdownMenuGroup>
              <DropdownMenuItem
                render={<Link search={{ section: "profile" }} to="/settings" />}
              >
                <UserRound aria-hidden="true" />
                Profile
              </DropdownMenuItem>
              <DropdownMenuItem
                render={
                  <Link
                    hash="settings-password"
                    search={{ section: "profile" }}
                    to="/settings"
                  />
                }
              >
                <KeyRound aria-hidden="true" />
                Password &amp; security
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator className="-mx-1 my-1" />
            <div className="flex items-center justify-between gap-3 px-1.5 py-1 text-sm">
              <span>Theme</span>
              <ThemeToggle />
            </div>
            <DropdownMenuSeparator className="-mx-1 my-1" />
            <DropdownMenuItem
              closeOnClick={false}
              disabled={isPending}
              onClick={() => mutate()}
            >
              {isPending ? (
                <Loader2 aria-hidden="true" className="animate-spin" />
              ) : (
                <LogOutIcon aria-hidden="true" />
              )}
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

type AccountAvatarProps = {
  name: string | undefined;
  image: string | null | undefined;
  size?: "sm" | "default";
};

function AccountAvatar({ name, image, size = "default" }: AccountAvatarProps) {
  return (
    <Avatar size={size} tone="info">
      <AvatarImage alt={name} src={image ?? undefined} />
      <AvatarFallback>{getInitials(name)}</AvatarFallback>
    </Avatar>
  );
}
