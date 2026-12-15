import { Link } from "@tanstack/react-router";

import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

import type { AnalyticsReport } from "./analytics.types";
import type { AnalyticsRangePreset } from "./shared/analytics-search";

/** The ranges short enough that a wider one may hold completed loads. */
const NARROWER_THAN_90_DAYS = new Set<AnalyticsRangePreset>([
  "last_7",
  "last_30",
  "this_month",
  "last_month",
]);

type AnalyticsEmptyStateProps = {
  deliveries: AnalyticsReport["summary"]["deliveries"];
  preset: AnalyticsRangePreset;
};

function loads(count: number) {
  return count === 1 ? "1 load" : `${count} loads`;
}

/**
 * A range with no completed load: one explanation in place of a page of
 * empty charts and tables, and the wider range when there is one to try.
 */
export function AnalyticsEmptyState({
  deliveries,
  preset,
}: AnalyticsEmptyStateProps) {
  const { active, cancelled } = deliveries;

  const elsewhere = [
    active > 0 ? `${loads(active)} active now` : null,
    cancelled > 0 ? `${loads(cancelled)} cancelled in this range` : null,
  ].filter((part) => part !== null);

  return (
    <section
      aria-label="No completed loads"
      className="bg-card text-card-foreground shadow-card rounded-2xl border"
    >
      <EmptyState
        action={
          NARROWER_THAN_90_DAYS.has(preset) ? (
            <Button
              nativeButton={false}
              render={<Link search={{ range: "last_90" }} to="/analytics" />}
            >
              Try the last 90 days
            </Button>
          ) : null
        }
        description={`Analytics is built from completed loads, and none finished in this range.${elsewhere.length > 0 ? ` ${elsewhere.join(" · ")}.` : ""}`}
        illustration="no-results"
        title="No completed loads in this range"
      />
    </section>
  );
}
