import { StatusChip } from "@/components/app/status-badge";

import type { User } from "../users.types";
import { UserAccessChips } from "./user-access";

type UserStatusChipsProps = {
  user: Pick<
    User,
    "banExpires" | "banReason" | "banned" | "emailVerified" | "role"
  >;
};

/** Admin rights, a ban and an unproven email, or that all is in order. */
export function UserStatusChips({ user }: UserStatusChipsProps) {
  const ordinary = user.role === "user" && !user.banned && user.emailVerified;

  if (ordinary) {
    return <StatusChip tone="on-time">Active</StatusChip>;
  }

  return (
    <>
      <UserAccessChips user={user} />
      {user.emailVerified ? null : (
        <StatusChip tone="at-risk">Email not verified</StatusChip>
      )}
    </>
  );
}
