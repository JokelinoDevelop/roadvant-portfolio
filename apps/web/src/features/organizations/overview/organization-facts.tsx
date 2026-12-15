import { Link } from "@tanstack/react-router";

import { CopyButton } from "@/components/app/copy-button";
import {
  FactRow,
  FactsList,
  FactsPanel,
  FactsSection,
} from "@/components/app/facts-panel";
import {
  OrganizationDate,
  OrganizationRelativeTime,
} from "@/components/app/organization-time";
import { formatTimeZoneLabel } from "@/lib/time-zone-name";

import type { OrganizationOverview } from "../organizations.types";

type OrganizationFactsProps = { organization: OrganizationOverview };

/** The organization's owner, activity, details and pending deletion. */
export function OrganizationFacts({ organization }: OrganizationFactsProps) {
  return (
    <FactsPanel aria-label="Organization properties">
      {organization.deletionScheduledFor ? (
        <FactsSection title="Deletion">
          <p className="text-destructive-text text-sm leading-normal">
            Its owner asked to delete it. The organization and all its data are
            erased on{" "}
            <span className="font-medium">
              <OrganizationDate value={organization.deletionScheduledFor} />
            </span>{" "}
            unless they cancel first.
          </p>
        </FactsSection>
      ) : null}
      <FactsSection title="Owner">
        {organization.owner ? (
          <FactsList>
            <FactRow label="Name">
              <Link
                className="truncate underline-offset-4 hover:underline"
                params={{ userId: organization.owner.id }}
                to="/users/$userId"
              >
                {organization.owner.name || organization.owner.email}
              </Link>
            </FactRow>
            <FactRow label="Email">
              <span className="truncate">{organization.owner.email}</span>
              <CopyButton
                label="owner email"
                value={organization.owner.email}
              />
            </FactRow>
          </FactsList>
        ) : (
          <p className="text-warning-text text-sm">
            No owner. Pick one from Edit so someone can manage the organization.
          </p>
        )}
      </FactsSection>
      <FactsSection title="Activity">
        <FactsList>
          <FactRow label="Last active">
            {organization.lastActiveAt ? (
              <OrganizationRelativeTime value={organization.lastActiveAt} />
            ) : (
              <span className="text-subtle-foreground font-normal">
                No one has signed in
              </span>
            )}
          </FactRow>
          <FactRow label="Created">
            <OrganizationDate value={organization.createdAt} />
          </FactRow>
        </FactsList>
      </FactsSection>
      <FactsSection title="Details">
        <FactsList>
          <FactRow label="Slug">
            <span className="min-w-0 break-all">{organization.slug}</span>
            <CopyButton label="slug" value={organization.slug} />
          </FactRow>
          <FactRow label="Time zone">
            {formatTimeZoneLabel(organization.timeZone)}
          </FactRow>
        </FactsList>
      </FactsSection>
    </FactsPanel>
  );
}
