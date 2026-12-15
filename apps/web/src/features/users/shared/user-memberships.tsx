import { organizationRoleDetails } from "@roadvant/shared/organization-permissions";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { OrganizationMark } from "@/features/organizations/shared/organization-identity-cell";

import type { User } from "../users.types";

type UserMembership = User["organizations"][number];

type UserMembershipsCellProps = {
  memberships: User["organizations"];
};

/**
 * Where a user works: their first organization and role, and how many more,
 * listed on hover. Organizations come alphabetically from the API.
 */
export function UserMembershipsCell({ memberships }: UserMembershipsCellProps) {
  const [first, ...rest] = memberships;

  if (!first) {
    return <span className="text-subtle-foreground">No organization</span>;
  }

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <OrganizationMark organization={first} />
      <div className="grid min-w-0 gap-px">
        <span className="truncate">{first.name}</span>
        <span className="text-muted-foreground text-meta truncate">
          {organizationRoleDetails[first.role].label}
        </span>
      </div>
      {rest.length > 0 ? <MoreMemberships memberships={rest} /> : null}
    </div>
  );
}

type MoreMembershipsProps = { memberships: UserMembership[] };

function MoreMemberships({ memberships }: MoreMembershipsProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            aria-label={`${memberships.length} more ${memberships.length === 1 ? "organization" : "organizations"}`}
            className="bg-accent text-muted-foreground text-meta hover:text-foreground focus-visible:ring-ring/50 shrink-0 rounded-full px-1.75 py-px font-medium tabular-nums outline-none focus-visible:ring-2"
            type="button"
          />
        }
      >
        +{memberships.length}
      </TooltipTrigger>
      <TooltipContent>
        <ul className="grid gap-0.5">
          {memberships.map((membership) => (
            <li key={membership.id}>
              {membership.name}
              <span className="text-background/70">
                {" "}
                · {organizationRoleDetails[membership.role].label}
              </span>
            </li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  );
}
