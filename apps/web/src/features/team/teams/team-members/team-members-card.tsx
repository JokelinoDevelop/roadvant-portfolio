import { customerAccessDetails } from "@roadvant/shared/teams";
import { useMutationState } from "@tanstack/react-query";
import { Copy, Plus, UserRoundMinus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { FactsEmpty } from "@/components/app/facts-panel";
import { OrganizationRelativeTime } from "@/components/app/organization-time";
import { SectionCard, SectionCardAction } from "@/components/app/section-card";
import { useDialogState } from "@/components/app/use-dialog-state";
import { RowMoreMenu } from "@/components/table/row-more-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { getInitials } from "@/utils/get-initials";

import { teamMemberRoleLabels } from "../../members/team-member-role";
import { isLimitedToTeams } from "../team-detail/team-detail.types";
import type { TeamDetailMember } from "../team-detail/team-detail.types";
import { teamsKeys } from "../teams.queries";
import { AddTeamMembersDialog } from "./add-team-members-dialog";
import { RemoveTeamMemberDialog } from "./remove-team-member-dialog";
import { useRemoveTeamMember } from "./remove-team-member.mutation";

type TeamMembersCardProps = {
  organizationId: string;
  team: { id: string; name: string };
  members: TeamDetailMember[];
  canManage: boolean;
};

const pendingVariablesSchema = z.object({ userId: z.string() });

/** Member, role, what they see, last active, actions: shared by the heading and rows. */
const ROW_COLUMNS =
  "grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-x-4 sm:grid-cols-[minmax(0,1fr)_6.5rem_6.5rem_2rem] md:grid-cols-[minmax(0,1fr)_6.5rem_8rem_6.5rem_2rem]";

/** Who is on the team: their role, what they see, and when they were last here. */
export function TeamMembersCard({
  organizationId,
  team,
  members,
  canManage,
}: TeamMembersCardProps) {
  const [adding, setAdding] = useState(false);
  const remove = useRemoveTeamMember(organizationId);

  // Asked first only for a member the team limits; kept while it closes.
  const confirmRemove = useDialogState<TeamDetailMember>();

  const pendingIds = useMutationState({
    filters: {
      mutationKey: [...teamsKeys.organization(organizationId), "membership"],
      status: "pending",
    },
    select: (mutation) =>
      pendingVariablesSchema.safeParse(mutation.state.variables).data?.userId,
  });

  const memberIds = new Set(members.map((member) => member.userId));

  function handleRemove(member: TeamDetailMember) {
    if (isLimitedToTeams(member)) {
      confirmRemove.show(member);

      return;
    }

    // Their access does not change, so the toast's Undo is enough.
    remove.mutate({
      teamId: team.id,
      userId: member.userId,
      name: member.name,
    });
  }

  return (
    <SectionCard
      action={
        canManage ? (
          <SectionCardAction onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" />
            Add members
          </SectionCardAction>
        ) : null
      }
      title={
        <>
          Members{" "}
          <span className="text-muted-foreground font-normal tabular-nums">
            {members.length}
          </span>
        </>
      }
    >
      {members.length === 0 ? (
        <FactsEmpty
          detail="Start with the people who work the same customers."
          onAdd={canManage ? () => setAdding(true) : undefined}
          title="No one is on this team yet"
        />
      ) : null}
      {members.length > 0 ? (
        <div className="grid grid-cols-[minmax(0,1fr)]">
          <div
            aria-hidden="true"
            className={`${ROW_COLUMNS} text-muted-foreground text-caps border-border-soft border-b pb-2 font-medium uppercase`}
          >
            <span>Member</span>
            <span className="hidden sm:block">Role</span>
            <span className="hidden md:block">Sees</span>
            <span className="hidden text-right sm:block">Last active</span>
            <span />
          </div>
          <ul className="divide-border-soft grid grid-cols-[minmax(0,1fr)] divide-y">
            {members.map((member) => (
              <TeamMemberRow
                key={member.userId}
                member={member}
                onRemove={canManage ? () => handleRemove(member) : undefined}
                pending={pendingIds.includes(member.userId)}
              />
            ))}
          </ul>
        </div>
      ) : null}

      {canManage ? (
        <AddTeamMembersDialog
          memberIds={memberIds}
          onOpenChange={setAdding}
          open={adding}
          organizationId={organizationId}
          team={team}
        />
      ) : null}
      {confirmRemove.payload ? (
        <RemoveTeamMemberDialog
          member={confirmRemove.payload}
          onOpenChange={(open) => {
            if (!open) {
              confirmRemove.hide();
            }
          }}
          open={confirmRemove.open}
          organizationId={organizationId}
          team={team}
        />
      ) : null}
    </SectionCard>
  );
}

type TeamMemberRowProps = {
  member: TeamDetailMember;
  pending: boolean;
  /** Absent for a role that cannot change the team. */
  onRemove?: () => void;
};

function TeamMemberRow({ member, pending, onRemove }: TeamMemberRowProps) {
  const displayName = member.name || member.email;

  return (
    <li className={`group/row ${ROW_COLUMNS} py-2.5`}>
      <div className="flex min-w-0 items-center gap-3">
        <Avatar>
          <AvatarImage alt={displayName} src={member.image ?? undefined} />
          <AvatarFallback>{getInitials(displayName)}</AvatarFallback>
        </Avatar>
        <div className="grid min-w-0 leading-tight">
          <span className="truncate font-medium">{displayName}</span>
          <span className="text-muted-foreground text-meta truncate">
            {member.email}
          </span>
        </div>
      </div>
      <span className="text-control hidden sm:block">
        {teamMemberRoleLabels[member.role]}
      </span>
      <span className="text-control hidden md:block">
        {isLimitedToTeams(member)
          ? customerAccessDetails.teams.label
          : customerAccessDetails.all.label}
      </span>
      <span className="text-muted-foreground text-control hidden text-right sm:block">
        {member.lastActiveAt ? (
          <OrganizationRelativeTime value={member.lastActiveAt} />
        ) : (
          "Never"
        )}
      </span>
      <RowMoreMenu disabled={pending} label={`More actions for ${displayName}`}>
        <DropdownMenuItem
          onClick={() => {
            void copyEmail(member.email);
          }}
        >
          <Copy aria-hidden="true" />
          Copy email
        </DropdownMenuItem>
        {onRemove ? (
          <DropdownMenuItem onClick={onRemove} variant="destructive">
            <UserRoundMinus aria-hidden="true" />
            Remove from team
          </DropdownMenuItem>
        ) : null}
      </RowMoreMenu>
    </li>
  );
}

async function copyEmail(email: string) {
  try {
    await navigator.clipboard.writeText(email);
    toast.success("Email copied.");
  } catch {
    toast.error("Couldn't copy the email. Copy it from the row instead.");
  }
}
