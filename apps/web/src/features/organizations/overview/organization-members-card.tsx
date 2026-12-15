import { organizationRoleDetails } from "@roadvant/shared/organization-permissions";
import { Link } from "@tanstack/react-router";

import {
  OrganizationDate,
  OrganizationRelativeTime,
} from "@/components/app/organization-time";
import { SectionCard, SectionCardNote } from "@/components/app/section-card";
import { Badge } from "@/components/ui/badge";
import { UserIdentityCell } from "@/features/users/shared/users-identity-cell";

import type { OrganizationMember } from "../organizations.types";

type OrganizationMembersCardProps = {
  /** The owner first, then by name, as the API orders them. */
  members: OrganizationMember[];
};

/**
 * Everyone in the organization with their role and when they were last here.
 * A name opens the person's own page.
 */
export function OrganizationMembersCard({
  members,
}: OrganizationMembersCardProps) {
  return (
    <SectionCard
      action={
        <span className="pr-5.5">
          <SectionCardNote>Owner first, then by name</SectionCardNote>
        </span>
      }
      className="gap-2 px-0 pb-2"
      title={<span className="px-5">Members · {members.length}</span>}
    >
      {members.length === 0 ? (
        <p className="text-muted-foreground px-5 pb-3 text-sm">
          No one belongs to this organization. Its owner was deleted; give it a
          new owner from Edit.
        </p>
      ) : (
        <div className="min-w-0 overflow-x-auto">
          <table className="w-full min-w-xl text-sm">
            <thead>
              <tr className="text-muted-foreground text-caps border-b text-left font-medium tracking-wide uppercase">
                <th className="py-2.5 pl-5.5 font-medium" scope="col">
                  Member
                </th>
                <th className="w-32 py-2.5 font-medium" scope="col">
                  Role
                </th>
                <th className="w-32 py-2.5 font-medium" scope="col">
                  Last active
                </th>
                <th className="w-32 py-2.5 pr-5.5 font-medium" scope="col">
                  Joined
                </th>
              </tr>
            </thead>
            <tbody className="divide-border-soft divide-y">
              {members.map((member) => (
                <MemberRow key={member.id} member={member} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}

type MemberRowProps = { member: OrganizationMember };

function MemberRow({ member }: MemberRowProps) {
  return (
    <tr className="hover:bg-accent/40 transition-colors">
      <td className="py-3 pl-5.5">
        <Link
          className="focus-visible:ring-ring/50 block rounded-md outline-none focus-visible:ring-2 [&_.font-medium]:underline-offset-4 hover:[&_.font-medium]:underline"
          params={{ userId: member.id }}
          to="/users/$userId"
        >
          <UserIdentityCell user={member} />
        </Link>
      </td>
      <td className="py-3">
        <Badge
          variant={member.role === "owner" ? "secondary" : "outline-muted"}
        >
          {organizationRoleDetails[member.role].label}
        </Badge>
      </td>
      <td className="text-muted-foreground py-3 tabular-nums">
        {member.lastActiveAt ? (
          <OrganizationRelativeTime value={member.lastActiveAt} />
        ) : (
          <span className="text-subtle-foreground">Never</span>
        )}
      </td>
      <td className="py-3 pr-5.5">
        <OrganizationDate value={member.joinedAt} />
      </td>
    </tr>
  );
}
