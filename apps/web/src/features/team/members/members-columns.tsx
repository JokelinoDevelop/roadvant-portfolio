import {
  customerAccessDetails,
  roleAlwaysSeesAllCustomers,
} from "@roadvant/shared/teams";
import type { ColumnDef } from "@tanstack/react-table";

import { OrganizationDate } from "@/components/app/organization-time";
import { Skeleton } from "@/components/ui/skeleton";
import {
  UserIdentityCell,
  UserIdentityCellSkeleton,
} from "@/features/users/shared/users-identity-cell";

import type { TeamMember } from "../team.types";
import { MembersRowActions } from "./members-row-actions";
import { teamMemberRoleLabels } from "./team-member-role";

export const membersColumns: ColumnDef<TeamMember>[] = [
  {
    cell: ({ row }) => {
      const { user } = row.original;

      if (!user) {
        return "N/A";
      }

      return <UserIdentityCell user={user} />;
    },
    header: "Member",
    id: "Member",
    meta: {
      label: "Member",
      className: "max-md:first:pl-3 max-md:[&_[data-slot=avatar]]:hidden",
      skeleton: <UserIdentityCellSkeleton />,
    },
  },
  {
    accessorKey: "role",
    cell: ({ row }) =>
      row.original.role === null ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        teamMemberRoleLabels[row.original.role]
      ),
    header: "Role",
    id: "Role",
    meta: { label: "Role", className: "w-[max(7rem,12cqw)] max-md:w-22" },
  },
  {
    accessorKey: "customerAccess",
    cell: ({ row }) => <MemberAccessCell member={row.original} />,
    enableGlobalFilter: false,
    header: "Customers they can see",
    id: "Customers they can see",
    meta: {
      hideOnPhone: true,
      label: "Customers they can see",
      className: "w-[max(13rem,22cqw)]",
    },
  },
  {
    cell: ({ row }) => <MemberTeamsCell teams={row.original.teams} />,
    enableGlobalFilter: false,
    header: "Teams",
    id: "Teams",
    meta: {
      hideOnPhone: true,
      label: "Teams",
      className: "w-[max(10rem,18cqw)]",
    },
  },
  {
    accessorKey: "createdAt",
    cell: ({ row }) => <OrganizationDate value={row.original.createdAt} />,
    enableGlobalFilter: false,
    header: "Joined",
    id: "Joined",
    meta: {
      hideOnPhone: true,
      label: "Joined",
      className: "hidden w-[max(7rem,12cqw)] xl:table-cell",
      skeleton: <Skeleton className="h-4 w-28" />,
    },
  },
  {
    cell: ({ row }) => <MembersRowActions member={row.original} />,
    enableGlobalFilter: false,
    enableHiding: false,
    id: "actions",
    meta: {
      className: "w-24 text-right max-md:w-19 max-md:last:pr-2",
      skeleton: <Skeleton className="ml-auto h-6 w-16" />,
    },
  },
];

type MemberAccessCellProps = {
  member: TeamMember;
};

/** Which customers the member sees, and why; a warning when that is none. */
function MemberAccessCell({ member }: MemberAccessCellProps) {
  if (member.role !== null && roleAlwaysSeesAllCustomers(member.role)) {
    return (
      <AccessLines
        detail={`Because of the ${teamMemberRoleLabels[member.role]} role`}
        label="All customers"
      />
    );
  }

  if (member.customerAccess === "all") {
    return <AccessLines detail="Set for this member" label="All customers" />;
  }

  if (member.teams.length === 0) {
    return (
      <span className="flex flex-col">
        <span>None yet</span>
        <span className="text-warning-text text-meta font-medium">
          Not on a team
        </span>
      </span>
    );
  }

  return (
    <AccessLines
      detail={
        member.teams.length === 1
          ? "From their team"
          : `From their ${member.teams.length} teams`
      }
      label={customerAccessDetails.teams.label}
    />
  );
}

type AccessLinesProps = { label: string; detail: string };

function AccessLines({ label, detail }: AccessLinesProps) {
  return (
    <span className="flex flex-col">
      <span>{label}</span>
      <span className="text-muted-foreground text-meta">{detail}</span>
    </span>
  );
}

type MemberTeamsCellProps = {
  teams: TeamMember["teams"];
};

function MemberTeamsCell({ teams }: MemberTeamsCellProps) {
  if (teams.length === 0) {
    return <span className="text-muted-foreground">—</span>;
  }

  return (
    <span className="text-control wrap-anywhere whitespace-normal">
      {teams.map((team) => team.name).join(", ")}
    </span>
  );
}
