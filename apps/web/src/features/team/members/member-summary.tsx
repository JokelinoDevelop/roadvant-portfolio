import type { ReactNode } from "react";

import { UserIdentityCell } from "@/features/users/shared/users-identity-cell";

import type { TeamMember } from "../team.types";

type MemberSummaryProps = {
  user: NonNullable<TeamMember["user"]>;
  /** Right-aligned context, e.g. the member's role. */
  trailing?: ReactNode;
};

/** Who a team dialog acts on, as a quiet strip under its header. */
export function MemberSummary({ user, trailing }: MemberSummaryProps) {
  return (
    <div className="bg-muted/60 flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <UserIdentityCell user={user} />
      </div>
      {trailing}
    </div>
  );
}
