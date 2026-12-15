import { organizationRoleDetails } from "@roadvant/shared/organization-permissions";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";

import { SectionCard } from "@/components/app/section-card";
import { Badge } from "@/components/ui/badge";
import { OrganizationMark } from "@/features/organizations/shared/organization-identity-cell";

import type { User } from "../users.types";

type UserOrganizationsCardProps = {
  /** Alphabetical, as the API orders them. */
  memberships: User["organizations"];
};

/** Where the user works and in what role; a row opens the organization. */
export function UserOrganizationsCard({
  memberships,
}: UserOrganizationsCardProps) {
  return (
    <SectionCard
      className="gap-2 px-0 pb-2"
      title={
        <span className="px-5">
          {memberships.length > 0
            ? `Organizations · ${memberships.length}`
            : "Organizations"}
        </span>
      }
    >
      {memberships.length === 0 ? (
        <p className="text-muted-foreground px-5 pb-3 text-sm">
          Not in any organization yet. They can create their own after verifying
          their email, or accept an invitation.
        </p>
      ) : (
        <ul className="divide-border-soft divide-y border-t">
          {memberships.map((membership) => (
            <li key={membership.id}>
              <Link
                className="hover:bg-accent/40 focus-visible:ring-ring/50 group flex items-center gap-3 px-5 py-3 outline-none focus-visible:ring-2 focus-visible:ring-inset"
                params={{ organizationId: membership.id }}
                to="/organizations/$organizationId"
              >
                <OrganizationMark organization={membership} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium underline-offset-4 group-hover:underline">
                  {membership.name}
                </span>
                <Badge
                  variant={
                    membership.role === "owner" ? "secondary" : "outline-muted"
                  }
                >
                  {organizationRoleDetails[membership.role].label}
                </Badge>
                <ChevronRight
                  aria-hidden="true"
                  className="text-subtle-foreground group-hover:text-foreground size-4 transition-colors"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
