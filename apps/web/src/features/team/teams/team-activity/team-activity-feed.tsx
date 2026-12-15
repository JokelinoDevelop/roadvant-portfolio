import { useInfiniteQuery } from "@tanstack/react-query";

import { FactsLink } from "@/components/app/facts-panel";
import { Skeleton } from "@/components/ui/skeleton";

import { teamsQueries } from "../teams.queries";
import { condenseTeamActivity } from "./team-activity";
import { TeamActivityTimeline } from "./team-activity-timeline";

type TeamActivityFeedProps = {
  organizationId: string;
  teamId: string;
  /** Opens the page's Activity tab, where the whole history is. */
  onViewAll: () => void;
};

/** The panel stays this tall however long the log gets. */
const PREVIEW_COUNT = 4;

/** The team's latest changes in the facts panel. */
export function TeamActivityFeed({
  organizationId,
  teamId,
  onViewAll,
}: TeamActivityFeedProps) {
  const { data, hasNextPage, isError, isPending, refetch } = useInfiniteQuery(
    teamsQueries.activity(organizationId, teamId)
  );

  if (isPending) {
    return (
      <div className="grid gap-3">
        <Skeleton className="h-8" />
        <Skeleton className="h-8" />
      </div>
    );
  }

  if (isError) {
    return (
      <p className="text-muted-foreground text-sm">
        Couldn&apos;t load the activity.{" "}
        <FactsLink
          onClick={() => {
            void refetch();
          }}
        >
          Try again
        </FactsLink>
      </p>
    );
  }

  const events = condenseTeamActivity(data.pages.flatMap((page) => page.data));

  return (
    <>
      {events.length === 0 ? (
        <p className="text-muted-foreground text-sm">No changes yet.</p>
      ) : (
        <TeamActivityTimeline events={events.slice(0, PREVIEW_COUNT)} />
      )}
      {events.length > PREVIEW_COUNT || hasNextPage ? (
        <div>
          <FactsLink onClick={onViewAll}>View all activity</FactsLink>
        </div>
      ) : null}
    </>
  );
}
