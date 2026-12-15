import { Link } from "@tanstack/react-router";
import { MailWarning } from "lucide-react";
import type { ReactNode } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getInitials } from "@/utils/get-initials";

type UserIdentityCellProps = {
  user: {
    name: string;
    email: string;
    emailVerified?: boolean;
    image: string | null;
  };
  /** Makes the name a link to this user's page, for the directory's rows. */
  linkToUserId?: string;
  /** Chips after the name: "Banned", "Admin". */
  badges?: ReactNode;
};

export function UserIdentityCell({
  user,
  linkToUserId,
  badges,
}: UserIdentityCellProps) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar>
        <AvatarImage alt={user.name} src={user.image ?? undefined} />
        <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 gap-px">
        <div className="flex min-w-0 items-center gap-1.5">
          {linkToUserId ? (
            <Link
              className="truncate font-medium underline-offset-4 hover:underline focus-visible:underline"
              params={{ userId: linkToUserId }}
              to="/users/$userId"
            >
              {user.name || user.email}
            </Link>
          ) : (
            <span className="truncate font-medium">{user.name || "—"}</span>
          )}
          {/* Verified is the norm; only the address still to prove is marked. */}
          {user.emailVerified === false ? <UnverifiedEmailMark /> : null}
          {badges}
        </div>
        <span className="text-muted-foreground text-meta truncate">
          {user.email}
        </span>
      </div>
    </div>
  );
}

export function UserIdentityCellSkeleton() {
  return (
    <div className="flex items-center gap-3">
      <Skeleton className="size-7" shape="circle" />
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-3.5 w-32" />
        <Skeleton className="h-3 w-40" />
      </div>
    </div>
  );
}

function UnverifiedEmailMark() {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            aria-label="Email not verified"
            className="text-warning-text focus-visible:ring-ring/50 inline-flex shrink-0 rounded-sm outline-none focus-visible:ring-2"
            type="button"
          />
        }
      >
        <MailWarning aria-hidden="true" className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent>Email not verified</TooltipContent>
    </Tooltip>
  );
}
