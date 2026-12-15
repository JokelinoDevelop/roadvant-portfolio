import { Link } from "@tanstack/react-router";

import { StatusChip } from "@/components/app/status-badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { formatDateInZone } from "@/lib/date-formatting";
import { getInitials } from "@/utils/get-initials";

import type { Organization } from "../organizations.types";

type OrganizationMarkProps = {
  organization: Pick<Organization, "logo" | "name">;
  /** `record` is the large navy mark heading the organization's own page. */
  shape?: "square" | "record";
};

/** An organization's logo, or its initials, as a rounded square. */
export function OrganizationMark({
  organization,
  shape = "square",
}: OrganizationMarkProps) {
  return (
    <Avatar shape={shape}>
      <AvatarImage
        alt={organization.name}
        src={organization.logo ?? undefined}
      />
      <AvatarFallback>{getInitials(organization.name)}</AvatarFallback>
    </Avatar>
  );
}

type OrganizationIdentityCellProps = {
  organization: Pick<
    Organization,
    "deletionScheduledFor" | "id" | "logo" | "name" | "slug"
  >;
};

/**
 * The organization's mark, its name linking to its page, and its slug, with
 * a chip while it is scheduled for deletion.
 */
export function OrganizationIdentityCell({
  organization,
}: OrganizationIdentityCellProps) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <OrganizationMark organization={organization} />
      <div className="grid min-w-0 gap-px">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            className="truncate font-medium underline-offset-4 hover:underline focus-visible:underline"
            params={{ organizationId: organization.id }}
            to="/organizations/$organizationId"
          >
            {organization.name}
          </Link>
          {organization.deletionScheduledFor ? (
            <DeletionChip scheduledFor={organization.deletionScheduledFor} />
          ) : null}
        </div>
        <span className="text-muted-foreground text-meta truncate">
          {organization.slug}
        </span>
      </div>
    </div>
  );
}

type DeletionChipProps = { scheduledFor: string };

/** "Deleting Dec 27": when the organization and its data go. */
export function DeletionChip({ scheduledFor }: DeletionChipProps) {
  const timeZone = useOrganizationTimeZone();

  return (
    <StatusChip className="shrink-0" tone="late">
      Deleting {formatDateInZone(scheduledFor, timeZone)}
    </StatusChip>
  );
}

export function OrganizationIdentityCellSkeleton() {
  return (
    <div className="flex items-center gap-3">
      <Skeleton className="size-7" />
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-3.5 w-40" />
        <Skeleton className="h-3 w-24" />
      </div>
    </div>
  );
}
