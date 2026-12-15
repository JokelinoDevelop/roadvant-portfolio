import type { ColumnDef } from "@tanstack/react-table";

import {
  OrganizationDate,
  OrganizationRelativeTime,
} from "@/components/app/organization-time";
import { Skeleton } from "@/components/ui/skeleton";

import type { Organization } from "../organizations.types";
import {
  OrganizationIdentityCell,
  OrganizationIdentityCellSkeleton,
} from "../shared/organization-identity-cell";
import { OrganizationsRowActions } from "./organizations-row-actions";

const unset = <span className="text-subtle-foreground">—</span>;

export const organizationColumns: ColumnDef<Organization>[] = [
  {
    accessorKey: "name",
    cell: ({ row }) => <OrganizationIdentityCell organization={row.original} />,
    enableHiding: false,
    header: "Organization",
    id: "Organization",
    meta: {
      label: "Organization",
      className: "w-[34%] max-md:w-auto max-md:[&_[data-slot=avatar]]:hidden",
      skeleton: <OrganizationIdentityCellSkeleton />,
    },
  },
  {
    accessorKey: "owner.name",
    cell: ({ row }) => <OwnerCell owner={row.original.owner} />,
    enableGlobalFilter: false,
    header: "Owner",
    id: "Owner",
    meta: {
      hideOnPhone: true,
      label: "Owner",
      className: "w-[24%]",
      skeleton: (
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-3 w-32" />
        </div>
      ),
    },
  },
  {
    accessorKey: "memberCount",
    cell: ({ row }) => <CountCell value={row.original.memberCount} />,
    enableGlobalFilter: false,
    header: () => <span className="block text-right">Members</span>,
    id: "Members",
    meta: {
      label: "Members",
      className: "w-24 max-md:w-20",
      skeleton: <Skeleton className="ml-auto h-4 w-6" />,
    },
  },
  {
    accessorKey: "activeDeliveryCount",
    cell: ({ row }) => <CountCell value={row.original.activeDeliveryCount} />,
    enableGlobalFilter: false,
    header: () => <span className="block text-right">Active loads</span>,
    id: "Active loads",
    meta: {
      hideOnPhone: true,
      label: "Active loads",
      className: "w-28",
      skeleton: <Skeleton className="ml-auto h-4 w-6" />,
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
    enableGlobalFilter: false,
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
    enableGlobalFilter: false,
    header: "Created",
    id: "Created",
    meta: {
      hideOnPhone: true,
      label: "Created",
      className: "w-32",
      skeleton: <Skeleton className="h-4 w-24" />,
    },
  },
  {
    cell: ({ row }) => <OrganizationsRowActions organization={row.original} />,
    enableGlobalFilter: false,
    enableHiding: false,
    header: () => <span className="sr-only">Actions</span>,
    id: "actions",
    meta: {
      className: "w-20 text-right last:pr-2",
      skeleton: <Skeleton className="ml-auto size-8" />,
    },
  },
];

type OwnerCellProps = { owner: Organization["owner"] };

function OwnerCell({ owner }: OwnerCellProps) {
  // Ownership lives on a separate membership row, so an organization can end
  // up without one — deleting the owning user cascades it away.
  if (!owner) {
    return <span className="text-warning-text">No owner</span>;
  }

  return (
    <div className="grid min-w-0 gap-px">
      <span className="truncate">{owner.name || owner.email}</span>
      <span className="text-muted-foreground text-meta truncate">
        {owner.email}
      </span>
    </div>
  );
}

type CountCellProps = { value: number };

function CountCell({ value }: CountCellProps) {
  return (
    <span className="block text-right tabular-nums">
      {value === 0 ? unset : value}
    </span>
  );
}
