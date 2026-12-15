import type { TeamActivityResponseDtoOutput } from "@roadvant/api-client";
import { customerAccessDetails } from "@roadvant/shared/teams";

export type TeamActivityEvent = TeamActivityResponseDtoOutput["data"][number];

/**
 * What happened, as a line of its own: "Assigned Acme". Uses the names the
 * audit log keeps, which read after a rename or a removal.
 */
export function describeTeamActivity({ details }: TeamActivityEvent) {
  switch (details.kind) {
    case "team_created": {
      return `Created the team “${details.teamName}”`;
    }

    case "team_renamed": {
      return `Renamed “${details.previousName}” to “${details.teamName}”`;
    }

    case "team_deleted": {
      return `Deleted the team “${details.teamName}”`;
    }

    case "member_added": {
      return `Added ${details.memberName}`;
    }

    case "member_removed": {
      return `Removed ${details.memberName}`;
    }

    case "customer_assigned": {
      return `Assigned ${details.customerName}`;
    }

    case "customer_unassigned": {
      return `Unassigned ${details.customerName}`;
    }

    case "member_access_changed": {
      return `Set ${details.memberName} to ${customerAccessDetails[details.to].label}`;
    }

    default: {
      return "Changed the team";
    }
  }
}

/**
 * A team's events, newest first, with a run of renames by one person read as
 * a single change: several tries at a name become "Renamed A to C", and a run
 * that ends where it began is left out.
 */
export function condenseTeamActivity(
  events: TeamActivityEvent[]
): TeamActivityEvent[] {
  const feed: TeamActivityEvent[] = [];

  for (const event of events) {
    const newer = feed.at(-1);

    if (
      newer?.details.kind === "team_renamed" &&
      event.details.kind === "team_renamed" &&
      newer.actor?.id === event.actor?.id
    ) {
      // Newest first: `event` is the earlier rename, so it has the first name.
      feed[feed.length - 1] = {
        ...newer,
        details: { ...newer.details, previousName: event.details.previousName },
      };

      continue;
    }

    feed.push(event);
  }

  return feed.filter(
    ({ details }) =>
      details.kind !== "team_renamed" ||
      details.previousName !== details.teamName
  );
}
