import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Pencil, UserRoundCog } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { KpiTile, KpiTiles } from "@/components/app/kpi-tile";
import { MoreMenuTrigger } from "@/components/app/more-menu-trigger";
import {
  OrganizationDateTime,
  OrganizationRelativeTime,
} from "@/components/app/organization-time";
import { RecordHeader } from "@/components/app/record-header";
import { RecordNotFound } from "@/components/app/record-not-found";
import { TopBar } from "@/components/app/top-bar";
import { DataTableError } from "@/components/table/data-table-error";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { authQueries } from "@/features/auth/auth.queries";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { formatDateInZone } from "@/lib/date-formatting";
import { isMissingRecordError } from "@/lib/missing-record";
import { getInitials } from "@/utils/get-initials";

import { UserStatusChips } from "../shared/user-status-chips";
import {
  UserActionDialogs,
  UserActionItems,
} from "../user-actions/user-actions";
import type { UserAction } from "../user-actions/user-actions";
import { UserSessionsCard } from "../user-sessions/user-sessions-card";
import { userSessionsQueries } from "../user-sessions/user-sessions.queries";
import { usersQueries } from "../users.queries";
import type { User } from "../users.types";
import { UserFacts } from "./user-facts";
import { UserOrganizationsCard } from "./user-organizations-card";

type UserDetailPageProps = {
  userId: string;
};

/** One user as the platform admin sees them: account, organizations, devices. */
export function UserDetailPage({ userId }: UserDetailPageProps) {
  const {
    data: user,
    error,
    isError,
    isPending,
    refetch,
  } = useQuery(usersQueries.detail(userId));

  const notFound = isError && isMissingRecordError(error);

  return (
    <div className="bg-muted flex min-h-full flex-col">
      <TopBar
        current={user ? user.name || user.email : undefined}
        parent={<Link to="/users">Users</Link>}
      />

      {isPending ? (
        <div className="grid gap-5 px-4 pt-5 md:px-6">
          <Skeleton className="h-52" />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
            <Skeleton className="h-80" />
            <Skeleton className="h-80" />
          </div>
        </div>
      ) : null}

      {notFound ? <UserNotFound /> : null}

      {isError && !notFound ? (
        <div className="p-6">
          <DataTableError
            description="Check your connection and try loading this user again."
            error={error}
            onRetry={() => {
              void refetch();
            }}
            title="Couldn't load user"
          />
        </div>
      ) : null}

      {/* A refetch that finds the user gone keeps the last copy; don't act on it. */}
      {user && !notFound ? <UserDocument user={user} /> : null}
    </div>
  );
}

/** A user id that is malformed, or of someone this admin cannot open. */
export function UserNotFound() {
  return (
    <RecordNotFound
      action={
        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          to="/users"
        >
          <ArrowLeft />
          Back to users
        </Link>
      }
      description="This user doesn't exist, has been deleted, or is an admin you can't open."
      title="User not found"
    />
  );
}

type UserDocumentProps = { user: User };

function UserDocument({ user }: UserDocumentProps) {
  const navigate = useNavigate();
  const [activeAction, setActiveAction] = useState<UserAction | null>(null);

  // The directory leaves the admin's own account out; a link can still land
  // here, and nobody should ban, delete or impersonate themself.
  const { data: viewerId } = useSuspenseQuery({
    ...authQueries.session(),
    select: (session) => session.data?.user.id,
  });

  const ownAccount = viewerId === user.id;

  return (
    <div className="flex flex-col gap-5 px-4 pt-5 pb-10 md:px-6">
      <UserHeader
        onAction={setActiveAction}
        ownAccount={ownAccount}
        user={user}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21.5rem] xl:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="grid min-w-0 gap-5">
          <UserOrganizationsCard memberships={user.organizations} />
          <UserSessionsCard user={user} />
        </div>
        <UserFacts ownAccount={ownAccount} user={user} />
      </div>

      <UserActionDialogs
        active={activeAction}
        onActiveChange={setActiveAction}
        onDeleted={() => {
          void navigate({ to: "/users" });
        }}
        user={user}
      />
    </div>
  );
}

type UserHeaderProps = {
  user: User;
  /** The admin's own account: only Edit applies. */
  ownAccount: boolean;
  onAction: (action: UserAction) => void;
};

/** The user's mark, state, name and actions, with their numbers underneath. */
function UserHeader({ user, ownAccount, onAction }: UserHeaderProps) {
  const displayName = user.name || user.email;

  return (
    <RecordHeader
      actions={
        <>
          <Button onClick={() => onAction("edit")} variant="outline">
            <Pencil aria-hidden="true" />
            Edit
          </Button>
          {ownAccount ? null : (
            <>
              <Button onClick={() => onAction("impersonate")} variant="outline">
                <UserRoundCog aria-hidden="true" />
                Impersonate
              </Button>
              <DropdownMenu>
                <MoreMenuTrigger
                  aria-label={`More actions for ${displayName}`}
                />
                <DropdownMenuContent align="end" className="w-52">
                  <UserActionItems
                    omit={["edit", "impersonate"]}
                    onSelect={onAction}
                    user={user}
                  />
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </>
      }
      mark={
        <Avatar shape="record">
          <AvatarImage alt={displayName} src={user.image ?? undefined} />
          <AvatarFallback>{getInitials(displayName)}</AvatarFallback>
        </Avatar>
      }
      // No "Platform admin" scope label: beside a person it reads as their role.
      meta={<UserStatusChips user={user} />}
      name={displayName}
      stats={<UserNumbers user={user} />}
      subtitle={
        <span className="inline-flex items-center gap-1.5">
          {user.email}
          <CopyButton label="email" value={user.email} />
        </span>
      }
    />
  );
}

type UserNumbersProps = { user: User };

/** When they were last here, where they are signed in, and where they work. */
function UserNumbers({ user }: UserNumbersProps) {
  const sessions = useQuery(userSessionsQueries.list(user.id));
  const timeZone = useOrganizationTimeZone();
  const organizationCount = user.organizations.length;

  return (
    <KpiTiles className="rounded-none border-0 shadow-none" columns={4}>
      <KpiTile
        detail={
          user.lastActiveAt ? (
            <OrganizationDateTime value={user.lastActiveAt} />
          ) : (
            "Has not signed in yet"
          )
        }
        label="Last active"
        value={
          user.lastActiveAt ? (
            <OrganizationRelativeTime value={user.lastActiveAt} />
          ) : (
            "Never"
          )
        }
      />
      <KpiTile
        detail="Expired sessions are left out"
        label="Signed-in devices"
        loading={sessions.isPending}
        value={sessions.data?.length ?? "—"}
      />
      <KpiTile
        detail={
          organizationCount === 0
            ? "Not a member anywhere yet"
            : "Where they are a member"
        }
        label="Organizations"
        value={organizationCount}
      />
      <KpiTile
        detail="On Roadvant since"
        label="Joined"
        value={formatDateInZone(user.createdAt, timeZone)}
      />
    </KpiTiles>
  );
}
