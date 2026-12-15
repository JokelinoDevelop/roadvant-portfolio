import type { ColumnDef } from "@tanstack/react-table";

import {
  OrganizationDate,
  OrganizationRelativeTime,
} from "@/components/app/organization-time";
import { selectionColumn } from "@/components/table/selection-column";
import { Skeleton } from "@/components/ui/skeleton";

import { UserAccessChips } from "../shared/user-access";
import { UserMembershipsCell } from "../shared/user-memberships";
import {
  UserIdentityCell,
  UserIdentityCellSkeleton,
} from "../shared/users-identity-cell";
import type { User } from "../users.types";
import { UsersRowActions } from "./users-row-actions";

export const userColumns: ColumnDef<User>[] = [
  selectionColumn(),
  {
    accessorKey: "name",
    cell: ({ row }) => (
      <UserIdentityCell
        badges={<UserAccessChips user={row.original} />}
        linkToUserId={row.original.id}
        user={row.original}
      />
    ),
    enableHiding: false,
    header: "User",
    id: "User",
    meta: {
      label: "User",
      className: "w-[40%] max-md:w-auto max-md:[&_[data-slot=avatar]]:hidden",
      skeleton: <UserIdentityCellSkeleton />,
    },
  },
  {
    accessorKey: "organizations",
    cell: ({ row }) => (
      <UserMembershipsCell memberships={row.original.organizations} />
    ),
    enableSorting: false,
    header: "Organization",
    id: "Organization",
    meta: {
      hideOnPhone: true,
      label: "Organization",
      className: "w-[28%]",
      skeleton: (
        <div className="flex items-center gap-2.5">
          <Skeleton className="size-7" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-3 w-16" />
          </div>
        </div>
      ),
    },
  },
  {
    accessorKey: "lastActiveAt",
    cell: ({ row }) =>
      row.original.lastActiveAt ? (
        <span className="text-muted-foreground tabular-nums">
          <OrganizationRelativeTime value={row.original.lastActiveAt} />
        </span>
      ) : (
        <span className="text-subtle-foreground">Never</span>
      ),
    header: "Last active",
    id: "Last active",
    meta: {
      hideOnPhone: true,
      label: "Last active",
      className: "w-36",
      skeleton: <Skeleton className="h-4 w-20" />,
    },
  },
  {
    accessorKey: "createdAt",
    cell: ({ row }) => <OrganizationDate value={row.original.createdAt} />,
    header: "Joined",
    id: "Joined",
    meta: {
      hideOnPhone: true,
      label: "Joined",
      className: "w-32",
      skeleton: <Skeleton className="h-4 w-24" />,
    },
  },
  {
    cell: ({ row }) => <UsersRowActions user={row.original} />,
    enableHiding: false,
    header: () => <span className="sr-only">Actions</span>,
    id: "actions",
    meta: {
      className: "w-20 text-right last:pr-2",
      skeleton: <Skeleton className="ml-auto size-8" />,
    },
  },
];
