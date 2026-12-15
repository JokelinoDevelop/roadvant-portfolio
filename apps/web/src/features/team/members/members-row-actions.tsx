import { roleAlwaysSeesAllCustomers } from "@roadvant/shared/teams";
import { Building2, Copy, ShieldCheck, UserRoundX } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { RowMoreMenu } from "@/components/table/row-more-menu";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  useActiveOrganizationRole,
  useOrganizationPermission,
} from "@/features/organizations/organization-permissions";

import type { TeamMember } from "../team.types";
import { ChangeMemberAccessDialog } from "./change-member-access-dialog";
import { ChangeMemberRoleDialog } from "./change-member-role-dialog";
import { RemoveMemberDialog } from "./remove-member-dialog";

type MembersRowActionsProps = {
  member: TeamMember;
};

export function MembersRowActions({ member }: MembersRowActionsProps) {
  const [activeDialog, setActiveDialog] = useState<
    "role" | "access" | "remove" | null
  >(null);

  const memberName = member.user?.name ?? "member";
  const actorRole = useActiveOrganizationRole();

  const canUpdateMembers = useOrganizationPermission({ member: ["update"] });
  const canRemoveMembers = useOrganizationPermission({ member: ["delete"] });
  // Only an owner changes or removes an owner; the API refuses anyone else.
  const canTouchMember = member.role !== "owner" || actorRole === "owner";
  const canChangeRole = canUpdateMembers && canTouchMember;
  const canRemove = canRemoveMembers && canTouchMember;

  // Owners and managers always see every customer, so theirs is fixed.
  const canChangeAccess =
    useOrganizationPermission({ team: ["update"] }) &&
    !roleAlwaysSeesAllCustomers(member.role);

  return (
    <>
      <RowMoreMenu
        contentClassName="w-auto min-w-48"
        label={`Actions for ${memberName}`}
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="block max-w-56 truncate">{memberName}</span>
          </DropdownMenuLabel>
          {canChangeRole ? (
            <DropdownMenuItem onClick={() => setActiveDialog("role")}>
              <ShieldCheck aria-hidden="true" />
              Change role
            </DropdownMenuItem>
          ) : null}
          {canChangeAccess ? (
            <DropdownMenuItem onClick={() => setActiveDialog("access")}>
              <Building2 aria-hidden="true" />
              Change customer access
            </DropdownMenuItem>
          ) : null}
          {member.user ? (
            <DropdownMenuItem onClick={() => copyEmail(member.user?.email)}>
              <Copy aria-hidden="true" />
              Copy email
            </DropdownMenuItem>
          ) : null}
          {canRemove ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setActiveDialog("remove")}
                variant="destructive"
              >
                <UserRoundX aria-hidden="true" />
                Remove from organization
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuGroup>
      </RowMoreMenu>

      <ChangeMemberRoleDialog
        member={member}
        onOpenChange={(open) => setActiveDialog(open ? "role" : null)}
        open={activeDialog === "role"}
      />
      <ChangeMemberAccessDialog
        member={member}
        onOpenChange={(open) => setActiveDialog(open ? "access" : null)}
        open={activeDialog === "access"}
      />
      <RemoveMemberDialog
        member={member}
        onOpenChange={(open) => setActiveDialog(open ? "remove" : null)}
        open={activeDialog === "remove"}
      />
    </>
  );
}

async function copyEmail(email: string | undefined) {
  if (!email) {
    return;
  }

  try {
    await navigator.clipboard.writeText(email);
    toast.success("Email copied.");
  } catch {
    toast.error("Couldn't copy the email. Copy it from the row instead.");
  }
}
