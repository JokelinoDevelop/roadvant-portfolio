import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

import { boardTabOf } from "../dispatch/dispatch-tabs";
import type { BoardTab } from "../dispatch/dispatch-tabs";
import type { DeliveryListView } from "../shared/delivery-list-views";

/** What an empty tab says, when no search or filter emptied it. */
const emptyTabCopy: Record<BoardTab, { title: string; description: string }> = {
  attention: {
    description: "Nothing is late, unassigned or quiet right now.",
    title: "All loads on track",
  },
  closeout: {
    description:
      "Delivered loads missing proof of delivery or with a charge to review show up here.",
    title: "Nothing to close out",
  },
  history: {
    description: "Completed and cancelled loads show up here.",
    title: "No finished loads yet",
  },
  on_site: {
    description: "A load shows here while its truck is at a stop.",
    title: "No trucks on site",
  },
  ongoing: {
    description: "Loads in progress or waiting on a driver show up here.",
    title: "No active loads",
  },
  unassigned: {
    description: "A load shows here until a driver has it.",
    title: "Every load has a driver",
  },
  today: {
    description: "Loads whose next stop is due today show up here.",
    title: "Nothing due today",
  },
};

/** What the list says when a page has no rows, by view and filters. */
type DeliveriesEmptyStateProps = {
  total: number | undefined;
  hasFilters: boolean;
  onClearFilters: () => void;
  onShowOngoing: () => void;
  status: DeliveryListView;
};

export function DeliveriesEmptyState({
  total,
  hasFilters,
  onClearFilters,
  onShowOngoing,
  status,
}: DeliveriesEmptyStateProps) {
  if (total !== 0) {
    return (
      <EmptyState
        compact
        illustration="no-results"
        title="No loads on this page"
      />
    );
  }

  if (status === "snoozed" && !hasFilters) {
    return (
      <EmptyState
        description="A load you snooze stays here until its time is up."
        illustration="no-requests"
        title="Nothing snoozed"
      />
    );
  }

  if (status === "attention" && !hasFilters) {
    return (
      <EmptyState
        action={
          <Button onClick={onShowOngoing} size="sm" variant="outline">
            View active loads
          </Button>
        }
        description="Nothing is late, unassigned or quiet right now."
        illustration="all-on-track"
        title="All loads on track"
      />
    );
  }

  if (!hasFilters) {
    const { title, description } =
      emptyTabCopy[boardTabOf(status) ?? "ongoing"];

    return (
      <EmptyState
        description={description}
        illustration="no-requests"
        title={title}
      />
    );
  }

  return (
    <EmptyState
      action={
        <Button onClick={onClearFilters} size="sm" variant="outline">
          Clear filters
        </Button>
      }
      description="Try another search or clear the filters."
      illustration="no-results"
      title="No matching loads"
    />
  );
}
