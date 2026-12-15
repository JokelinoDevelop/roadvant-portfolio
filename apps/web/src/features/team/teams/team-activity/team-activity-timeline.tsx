import { OrganizationRelativeTime } from "@/components/app/organization-time";

import { describeTeamActivity } from "./team-activity";
import type { TeamActivityEvent } from "./team-activity";
import { teamActivityIcons } from "./team-activity-icons";

type TeamActivityTimelineProps = {
  events: TeamActivityEvent[];
};

/** Changes down a line, newest first: what happened, then who and when. */
export function TeamActivityTimeline({ events }: TeamActivityTimelineProps) {
  return (
    <ol className="grid">
      {events.map((event, index) => (
        <li className="flex min-w-0 gap-3" key={event.id}>
          <div className="flex flex-col items-center">
            <span
              aria-hidden="true"
              className="bg-accent text-foreground/75 flex size-6 shrink-0 items-center justify-center rounded-full [&_svg]:size-3"
            >
              {teamActivityIcons[event.details.kind]}
            </span>
            {index < events.length - 1 ? (
              <span
                aria-hidden="true"
                className="bg-border-soft my-1 w-px flex-1"
              />
            ) : null}
          </div>
          <div className="grid min-w-0 gap-0.5 pb-3.5 leading-snug">
            <p className="text-control font-medium wrap-break-word">
              {describeTeamActivity(event)}
            </p>
            <p className="text-muted-foreground text-meta">
              {event.actor?.name ?? "Roadvant"} ·{" "}
              <OrganizationRelativeTime value={event.occurredAt} />
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
