import { organizationRoleDetails } from "@roadvant/shared/organization-permissions";
import { Calculator, Crown, Handshake, ShieldCheck, Truck } from "lucide-react";

import { RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

import type { TeamMemberRole } from "../team.types";
import { teamMemberRoleLabels } from "./team-member-role";

/** Each role's mark and tint; what it means comes from the shared role details. */
export const roleMeta: Record<
  TeamMemberRole,
  { icon: typeof Crown; tone: string }
> = {
  owner: { icon: Crown, tone: "bg-warning-soft text-warning-text" },
  manager: { icon: ShieldCheck, tone: "bg-info-soft text-primary-text" },
  broker: { icon: Handshake, tone: "bg-success-soft text-success-text" },
  dispatcher: { icon: Truck, tone: "bg-muted text-muted-foreground" },
  accounting: { icon: Calculator, tone: "bg-muted text-muted-foreground" },
};

type RoleOptionProps = {
  id: string;
  role: TeamMemberRole;
  current: boolean;
  selected: boolean;
};

/** One row of the role list: radio, mark, name and what the role can do. */
export function RoleOption({ id, role, current, selected }: RoleOptionProps) {
  const { icon: Icon, tone } = roleMeta[role];
  const { description } = organizationRoleDetails[role];
  const descriptionId = `${id}-description`;

  return (
    <label
      className={cn(
        "hover:bg-muted/60 flex cursor-pointer items-start gap-3 px-3 py-3 transition-colors",
        selected && "bg-selected hover:bg-selected"
      )}
      htmlFor={id}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-md",
          tone
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="text-sm font-medium" id={`${id}-label`}>
            {teamMemberRoleLabels[role]}
          </span>
          {current ? (
            <span className="text-muted-foreground bg-background text-2xs rounded border px-1.5 leading-4 font-medium">
              Current
            </span>
          ) : null}
        </span>
        <span
          className="text-muted-foreground mt-0.5 block text-xs leading-relaxed"
          id={descriptionId}
        >
          {description}
        </span>
      </span>
      <RadioGroupItem
        aria-describedby={descriptionId}
        aria-labelledby={`${id}-label`}
        className="mt-2"
        id={id}
        value={role}
      />
    </label>
  );
}
