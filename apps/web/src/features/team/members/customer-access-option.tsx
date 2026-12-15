import { customerAccessDetails } from "@roadvant/shared/teams";
import type { CustomerAccess } from "@roadvant/shared/teams";
import { Building2, UsersRound } from "lucide-react";

import { RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

/** Each access level's mark and tint; what it means comes from the shared details. */
export const customerAccessMeta: Record<
  CustomerAccess,
  { icon: typeof Building2; tone: string }
> = {
  all: { icon: Building2, tone: "bg-info-soft text-primary-text" },
  teams: { icon: UsersRound, tone: "bg-muted text-muted-foreground" },
};

type CustomerAccessOptionProps = {
  id: string;
  access: CustomerAccess;
  current: boolean;
  selected: boolean;
};

/** One row of the access list: radio, mark, name and what the member sees. */
export function CustomerAccessOption({
  id,
  access,
  current,
  selected,
}: CustomerAccessOptionProps) {
  const { icon: Icon, tone } = customerAccessMeta[access];
  const { label, description } = customerAccessDetails[access];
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
            {label}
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
        value={access}
      />
    </label>
  );
}
