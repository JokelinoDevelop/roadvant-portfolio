import { UsersRound } from "lucide-react";

import { useCustomerAccess } from "./use-customer-access";

/**
 * Tells a member set to Team customers that the figures below cover only
 * their teams' customers, so a total is not read as the organization's.
 */
export function TeamCustomersNote() {
  return (
    <p className="text-muted-foreground flex items-center gap-2 border-b px-4 py-2 text-xs">
      <UsersRound aria-hidden="true" className="size-3.5" />
      Your teams&apos; customers only
    </p>
  );
}

type TeamCustomersScopeProps = {
  organizationId: string;
};

/** The inline form of {@link TeamCustomersNote}, beside a section title; nothing for others. */
export function TeamCustomersScope({
  organizationId,
}: TeamCustomersScopeProps) {
  const { restricted } = useCustomerAccess(organizationId);

  if (!restricted) {
    return null;
  }

  return (
    <span className="text-muted-foreground text-xs">Your teams’ customers</span>
  );
}
