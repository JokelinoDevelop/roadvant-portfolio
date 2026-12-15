import { ArrowRight, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup } from "@/components/ui/radio-group";
import { useActiveOrganizationRole } from "@/features/organizations/organization-permissions";

import type { TeamMember, TeamMemberRole } from "../team.types";
import { useChangeMemberRole } from "./change-member-role.mutation";
import { MemberSummary } from "./member-summary";
import { RoleOption } from "./role-option";
import { assignableRoles, teamMemberRoleLabels } from "./team-member-role";

type ChangeMemberRoleDialogProps = {
  member: TeamMember;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function ChangeMemberRoleDialog({
  member,
  onOpenChange,
  open,
}: ChangeMemberRoleDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <ChangeMemberRoleForm
          key={member.id}
          member={member}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

type ChangeMemberRoleFormProps = {
  member: TeamMember;
  onDone: () => void;
};

function ChangeMemberRoleForm({ member, onDone }: ChangeMemberRoleFormProps) {
  const { mutate, isPending } = useChangeMemberRole();
  const [selectedRole, setSelectedRole] = useState<TeamMemberRole>(member.role);
  const radioGroupName = useId();
  const actorRole = useActiveOrganizationRole();

  const roles = actorRole ? assignableRoles(actorRole) : [];

  const memberName = member.user?.name || "this member";
  const firstName = member.user?.name?.trim().split(/\s+/u)[0] || undefined;
  const title = firstName ? `Change ${firstName}’s role` : "Change member role";
  const hasChanged = selectedRole !== member.role;
  const promotesToOwner = hasChanged && selectedRole === "owner";

  function handleSave() {
    if (!hasChanged || isPending) {
      return;
    }

    mutate(
      {
        memberId: member.id,
        organizationId: member.organizationId,
        role: selectedRole,
      },
      { onSuccess: onDone }
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          Roles decide what someone can see and change in this organization.
        </DialogDescription>
      </DialogHeader>

      {member.user ? (
        <MemberSummary
          trailing={
            <Badge variant="outline-muted">
              {teamMemberRoleLabels[member.role]}
            </Badge>
          }
          user={member.user}
        />
      ) : null}

      <RadioGroup
        aria-label={`Role for ${memberName}`}
        disabled={isPending}
        name={radioGroupName}
        onValueChange={(role) => {
          const selected = roles.find((item) => item === role);

          if (selected) {
            setSelectedRole(selected);
          }
        }}
        value={selectedRole}
        variant="list"
      >
        {roles.map((role) => (
          <RoleOption
            current={member.role === role}
            id={`${radioGroupName}-${role}`}
            key={role}
            role={role}
            selected={selectedRole === role}
          />
        ))}
      </RadioGroup>

      {promotesToOwner ? (
        <p className="bg-warning-soft text-warning-text flex gap-2 rounded-lg px-3 py-2.5 text-xs leading-relaxed">
          <TriangleAlert
            aria-hidden="true"
            className="mt-px size-3.5 shrink-0"
          />
          {firstName ?? "They"} will be able to change every setting and delete
          the organization.
        </p>
      ) : null}

      <DialogFooter className="items-center sm:justify-between">
        <span
          aria-live="polite"
          className="text-muted-foreground hidden items-center gap-1.5 text-xs sm:flex"
        >
          {hasChanged ? (
            <>
              {teamMemberRoleLabels[member.role]}
              <ArrowRight aria-hidden="true" className="size-3" />
              <span className="text-foreground font-medium">
                {teamMemberRoleLabels[selectedRole]}
              </span>
            </>
          ) : (
            "No changes yet"
          )}
        </span>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <DialogClose
            render={
              <Button type="button" variant="outline">
                Cancel
              </Button>
            }
          />
          <Button
            disabled={!hasChanged || isPending}
            onClick={handleSave}
            type="button"
          >
            Save changes
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}
