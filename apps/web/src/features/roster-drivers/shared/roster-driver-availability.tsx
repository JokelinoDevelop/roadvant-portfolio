import { Link } from "@tanstack/react-router";

import { OrganizationDateTime } from "@/components/app/organization-time";
import { StatusChip } from "@/components/app/status-badge";
import type { StatusDotTone } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";

import type {
  RosterDriverAvailability,
  RosterDriverAvailabilityStatus,
} from "../roster-drivers.types";

export const availabilityLabels: Record<
  RosterDriverAvailabilityStatus,
  string
> = {
  free: "Free",
  pending_request: "Request pending",
  on_load: "On a load",
};

const availabilityVariants = {
  free: "success",
  pending_request: "warning",
  on_load: "info",
} as const satisfies Record<RosterDriverAvailabilityStatus, string>;

type RosterDriverAvailabilityBadgeProps = {
  availability: Pick<RosterDriverAvailability, "status">;
  archived?: boolean;
};

/** Free, waiting on an offer, or on a load; archived drivers take no loads. */
export function RosterDriverAvailabilityBadge({
  availability,
  archived = false,
}: RosterDriverAvailabilityBadgeProps) {
  if (archived) {
    return <Badge variant="outline-muted">Archived</Badge>;
  }

  return (
    <Badge variant={availabilityVariants[availability.status]}>
      {availabilityLabels[availability.status]}
    </Badge>
  );
}

/** The dot beside each availability, in the list and its quick filters. */
export const availabilityTones = {
  free: "on-time",
  pending_request: "at-risk",
  on_load: "accent",
} as const satisfies Record<RosterDriverAvailabilityStatus, StatusDotTone>;

type RosterDriverStatusChipProps = {
  availability: Pick<RosterDriverAvailability, "status">;
  archived: boolean;
};

/** The same state as a white chip led by a dot, for lists and page headers. */
export function RosterDriverStatusChip({
  availability,
  archived,
}: RosterDriverStatusChipProps) {
  if (archived) {
    return <StatusChip tone="off">Archived</StatusChip>;
  }

  return (
    <StatusChip tone={availabilityTones[availability.status]}>
      {availabilityLabels[availability.status]}
    </StatusChip>
  );
}

type RosterDriverAvailabilityDetailProps = {
  availability: RosterDriverAvailability;
};

/** Which load the driver is on or offered, and when tracking last saw them. */
export function RosterDriverAvailabilityDetail({
  availability,
}: RosterDriverAvailabilityDetailProps) {
  if (availability.status === "free") {
    return null;
  }

  // The load belongs to a customer outside the viewer's teams: the status
  // shows, the load does not.
  if (availability.delivery === null) {
    return (
      <span className="text-subtle-foreground text-xs">
        Another team&apos;s load
      </span>
    );
  }

  return (
    <span className="text-subtle-foreground text-xs">
      <Link
        className="underline-offset-4 hover:underline"
        onClick={(event) => event.stopPropagation()}
        params={{ id: availability.delivery.id }}
        to="/deliveries/$id"
      >
        {availability.delivery.loadNumber}
      </Link>
      {availability.lastLocationAt ? (
        <>
          {" · seen "}
          <OrganizationDateTime value={availability.lastLocationAt} />
        </>
      ) : null}
    </span>
  );
}
