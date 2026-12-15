import {
  FactRow,
  FactsList,
  FactsPanel,
  FactsSection,
} from "@/components/app/facts-panel";
import {
  OrganizationDate,
  OrganizationDateTime,
} from "@/components/app/organization-time";

import { userRoleLabels } from "../shared/user-role";
import type { User } from "../users.types";

type UserFactsProps = {
  user: User;
  /** The admin's own account, which they manage from Settings instead. */
  ownAccount: boolean;
};

/** The account's facts, and its ban if it has one. */
export function UserFacts({ user, ownAccount }: UserFactsProps) {
  return (
    <FactsPanel aria-label="User properties">
      {user.banned ? (
        <FactsSection title="Ban">
          <p className="text-destructive-text text-sm leading-normal">
            Signed out and blocked from signing in
            {user.banExpires ? (
              <>
                {" until "}
                <span className="font-medium">
                  <OrganizationDate value={user.banExpires} />
                </span>
              </>
            ) : (
              ", with no end date"
            )}
            .{" "}
            {user.banReason ? `Reason: ${user.banReason}` : "No reason given."}
          </p>
        </FactsSection>
      ) : null}
      <FactsSection title="Account">
        <FactsList>
          <FactRow label="Platform role">{userRoleLabels[user.role]}</FactRow>
          <FactRow label="Email">
            {user.emailVerified ? (
              "Verified"
            ) : (
              <span className="text-warning-text">Not verified</span>
            )}
          </FactRow>
          <FactRow label="Joined">
            <OrganizationDate value={user.createdAt} />
          </FactRow>
          <FactRow label="Updated">
            <span className="text-muted-foreground font-normal">
              <OrganizationDateTime value={user.updatedAt} />
            </span>
          </FactRow>
        </FactsList>
      </FactsSection>
      {ownAccount ? (
        <FactsSection title="Your account">
          <p className="text-muted-foreground text-sm leading-normal">
            This is you. Manage your own account from Settings.
          </p>
        </FactsSection>
      ) : null}
    </FactsPanel>
  );
}
