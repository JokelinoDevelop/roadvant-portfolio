import { useInfiniteQuery } from "@tanstack/react-query";

import { AppButton } from "@/components/app/app-button";
import { SectionCard } from "@/components/app/section-card";
import { DataTableError } from "@/components/table/data-table-error";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { formatDateInZone, formatTimeInZone } from "@/lib/date-formatting";

import { teamsQueries } from "../teams.queries";
import { condenseTeamActivity, describeTeamActivity } from "./team-activity";
import type { TeamActivityEvent } from "./team-activity";
import { teamActivityIcons } from "./team-activity-icons";

type TeamActivityHistoryProps = {
  organizationId: string;
  teamId: string;
};

/**
 * Every change to the team, newest first, a day at a time: the page's
 * Activity tab. Older pages load on request, so it never grows on its own.
 */
export function TeamActivityHistory({
  organizationId,
  teamId,
}: TeamActivityHistoryProps) {
  const timeZone = useOrganizationTimeZone();

  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isError,
    isFetchingNextPage,
    isPending,
    refetch,
  } = useInfiniteQuery(teamsQueries.activity(organizationId, teamId));

  const events = condenseTeamActivity(
    (data?.pages ?? []).flatMap((page) => page.data)
  );

  return (
    <SectionCard title="Activity">
      {isPending ? (
        <div className="grid gap-3">
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
        </div>
      ) : null}
      {isError && !data ? (
        <DataTableError
          description="Check your connection and try loading it again."
          error={error}
          onRetry={() => {
            void refetch();
          }}
          title="Couldn't load activity"
        />
      ) : null}
      {data && events.length === 0 ? (
        <p className="text-muted-foreground text-sm">No changes yet.</p>
      ) : null}
      {groupByDay(events, timeZone).map(({ day, dayEvents }) => (
        <section className="grid grid-cols-[minmax(0,1fr)] gap-1" key={day}>
          <h3 className="text-muted-foreground text-caps border-border-soft border-b pb-2 font-medium uppercase">
            {day}
          </h3>
          <ul className="divide-border-soft grid grid-cols-[minmax(0,1fr)] divide-y">
            {dayEvents.map((event) => (
              <li
                className="flex min-w-0 items-center gap-3 py-2.5"
                key={event.id}
              >
                <span
                  aria-hidden="true"
                  className="bg-accent text-foreground/75 flex size-7 shrink-0 items-center justify-center rounded-full [&_svg]:size-3.5"
                >
                  {teamActivityIcons[event.details.kind]}
                </span>
                <p className="min-w-0 flex-1 truncate">
                  <span className="font-medium">
                    {describeTeamActivity(event)}
                  </span>{" "}
                  <span className="text-muted-foreground text-control">
                    by {event.actor?.name ?? "Roadvant"}
                  </span>
                </p>
                <time
                  className="text-muted-foreground text-control w-20 shrink-0 text-right tabular-nums"
                  dateTime={event.occurredAt}
                >
                  {formatTimeInZone(event.occurredAt, timeZone)}
                </time>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {hasNextPage ? (
        <div>
          <AppButton
            isLoading={isFetchingNextPage}
            onClick={() => {
              void fetchNextPage();
            }}
            size="sm"
            variant="outline"
          >
            Show older
          </AppButton>
        </div>
      ) : null}
    </SectionCard>
  );
}

/** Newest-first events under the organization's calendar day they fell on. */
function groupByDay(events: TeamActivityEvent[], timeZone: string) {
  const days: { day: string; dayEvents: TeamActivityEvent[] }[] = [];

  for (const event of events) {
    const day = formatDateInZone(event.occurredAt, timeZone);
    const last = days.at(-1);

    if (last?.day === day) {
      last.dayEvents.push(event);
    } else {
      days.push({ day, dayEvents: [event] });
    }
  }

  return days;
}
