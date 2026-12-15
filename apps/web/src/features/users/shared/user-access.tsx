import { StatusChip } from "@/components/app/status-badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { formatDateInZone } from "@/lib/date-formatting";

import type { User } from "../users.types";
import { userRoleLabels } from "./user-role";

type UserAccessChipsProps = {
  user: Pick<User, "role" | "banned" | "banReason" | "banExpires">;
};

/**
 * Only what sets a user apart: platform admin rights, or a ban. Everyone
 * else is an ordinary, active user, and shows nothing.
 */
export function UserAccessChips({ user }: UserAccessChipsProps) {
  const privileged = user.role !== "user";

  if (!(privileged || user.banned)) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {user.banned ? <BannedChip user={user} /> : null}
      {privileged ? (
        <StatusChip tone="accent">{userRoleLabels[user.role]}</StatusChip>
      ) : null}
    </div>
  );
}

type BannedChipProps = {
  user: Pick<User, "banReason" | "banExpires">;
};

/** "Banned", with the reason and how long it lasts on hover. */
function BannedChip({ user }: BannedChipProps) {
  const timeZone = useOrganizationTimeZone();

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          // A button so keyboard users can reach the reason too.
          <button
            aria-label="Banned: show the reason"
            className="focus-visible:ring-ring/50 rounded-full outline-none focus-visible:ring-2"
            type="button"
          />
        }
      >
        <StatusChip tone="late">Banned</StatusChip>
      </TooltipTrigger>
      <TooltipContent>
        <div className="grid gap-0.5">
          <span>{user.banReason || "No reason given"}</span>
          <span className="text-background/70">
            {user.banExpires
              ? `Until ${formatDateInZone(user.banExpires, timeZone)}`
              : "No end date"}
          </span>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
