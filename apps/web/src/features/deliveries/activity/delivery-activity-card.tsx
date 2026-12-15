import { useQueries } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { RotateCcw } from "lucide-react";
import { useState } from "react";

import { SectionCard } from "@/components/app/section-card";
import { DataTableError } from "@/components/table/data-table-error";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DeliveryUpdates } from "@/features/notifications/delivery-updates";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { useNow } from "@/hooks/use-now";

import { deliveriesQueries } from "../deliveries.queries";
import type { DeliveryStop } from "../deliveries.types";
import { boardDayLabel, localDay } from "../shared/board-days";
import { groupActivity } from "./activity-groups";
import type { ActivityItem } from "./activity-groups";
import { activityLook, activityTopicLabels } from "./activity-look";
import type { ActivityTopic } from "./activity-look";
import {
  DeliveryActivityEventRow,
  UnansweredCheckInsRow,
} from "./delivery-activity-event";

type DeliveryActivityCardProps = {
  id: string;
  organizationId: string;
  loadNumber: string;
  /** The current plan, so arrival and departure changes read in stop-local time. */
  stops: DeliveryStop[];
};

const TOPICS = ["stops", "driver", "customer", "paperwork"] as const;

type ActivityFilter = ActivityTopic | "all";

type ActivityDay = { day: string; items: ActivityItem[] };

/** When a row happened: its event's time, or its newest check-in's. */
function occurredAt(item: ActivityItem) {
  return item.kind === "event"
    ? item.event.occurredAt
    : (item.events[0]?.occurredAt ?? "");
}

/** The rows under the day they happened on, newest day first. */
function byDay(items: ActivityItem[], timeZone: string) {
  const days: ActivityDay[] = [];

  for (const item of items) {
    const day = localDay(Date.parse(occurredAt(item)), timeZone);
    const current = days.at(-1);

    if (current?.day === day) {
      current.items.push(item);
    } else {
      days.push({ day, items: [item] });
    }
  }

  return days;
}

/**
 * Everything recorded on the load, newest first, under the day it happened.
 * Older events load on request and stay on screen; the URL keeps how far
 * back the list goes. The filter narrows what is on screen to one subject.
 * What is new to the signed-in user opens beside the title.
 */
export function DeliveryActivityCard({
  id,
  organizationId,
  loadNumber,
  stops,
}: DeliveryActivityCardProps) {
  const { activityPage } = useSearch({ from: "/_protected/deliveries/$id" });
  const navigate = useNavigate({ from: "/deliveries/$id" });
  const timeZone = useOrganizationTimeZone();
  const now = useNow(60_000);

  const pages = useQueries({
    queries: Array.from({ length: activityPage }, (_, index) =>
      deliveriesQueries.activity(organizationId, id, index + 1)
    ),
  });

  const loaded = pages.flatMap((page) => page.data?.data ?? []);
  const meta = pages.find((page) => page.data)?.data?.meta;
  const failed = pages.find((page) => page.isError);
  const isFetching = pages.some((page) => page.isFetching);
  const isPending = pages.some((page) => page.isPending);
  const [filter, setFilter] = useState<ActivityFilter>("all");

  const shown =
    filter === "all"
      ? loaded
      : loaded.filter((event) => activityLook(event).topic === filter);

  const days = byDay(groupActivity(shown), timeZone);

  const refetch = () => {
    for (const page of pages) {
      void page.refetch();
    }
  };

  return (
    <SectionCard
      action={
        <div className="flex items-center gap-2">
          <DeliveryUpdates
            deliveryId={id}
            loadNumber={loadNumber}
            organizationId={organizationId}
          />
          <Button
            aria-label="Refresh activity"
            disabled={isFetching}
            onClick={refetch}
            size="icon-sm"
            variant="ghost"
          >
            <RotateCcw />
          </Button>
        </div>
      }
      aria-label="Activity"
      title="Activity"
    >
      <ToggleGroup
        aria-label="Show activity about"
        onValueChange={(values) => {
          const next = [...TOPICS, "all" as const].find(
            (topic) => topic === values[0]
          );

          if (next) {
            setFilter(next);
          }
        }}
        size="sm"
        value={[filter]}
        variant="segmented"
      >
        <ToggleGroupItem value="all">All</ToggleGroupItem>
        {TOPICS.map((topic) => (
          <ToggleGroupItem key={topic} value={topic}>
            {activityTopicLabels[topic]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div aria-busy={isFetching} className="space-y-5">
        {days.map(({ day, items }) => (
          <section aria-label={boardDayLabel(day, now, timeZone)} key={day}>
            <h3 className="text-muted-foreground text-meta after:bg-border flex items-center gap-3 pb-3 font-medium after:h-px after:flex-1">
              {boardDayLabel(day, now, timeZone)}
            </h3>
            <ol>
              {items.map((item) =>
                item.kind === "event" ? (
                  <DeliveryActivityEventRow
                    event={item.event}
                    key={item.key}
                    stops={stops}
                  />
                ) : (
                  <UnansweredCheckInsRow
                    events={item.events}
                    key={item.key}
                    stops={stops}
                    unanswered={item.unanswered}
                  />
                )
              )}
            </ol>
          </section>
        ))}
        {isPending ? (
          <div aria-label="Loading activity" className="space-y-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : null}
        {failed ? (
          <DataTableError
            description="Check your connection and try loading activity again."
            error={failed.error}
            onRetry={refetch}
            title="Couldn't load activity"
          />
        ) : null}
        {!(isPending || failed) && shown.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">
            {loaded.length === 0
              ? "No activity yet."
              : "Nothing about this in the events shown."}
          </p>
        ) : null}
        {meta && meta.pageCount > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="text-muted-foreground text-xs">
              {loaded.length < meta.total
                ? `Showing the newest ${loaded.length} of ${meta.total} events`
                : `All ${meta.total} events`}
            </p>
            {activityPage < meta.pageCount ? (
              <Button
                disabled={isFetching}
                onClick={() => {
                  void navigate({
                    resetScroll: false,
                    search: (previous) => ({
                      ...previous,
                      activityPage: activityPage + 1,
                    }),
                  });
                }}
                size="sm"
                variant="outline"
              >
                Show older
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}
