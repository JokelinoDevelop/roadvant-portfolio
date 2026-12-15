import { ListCardTabs } from "@/components/app/list-card";
import { ScrollArea } from "@/components/ui/scroll-area";

import type { AnalyticsDateRange, AnalyticsReport } from "../analytics.types";
import { AnalyticsInsightList } from "../insights/analytics-insight-list";
import type {
  AnalyticsMetric,
  AnalyticsView,
} from "../shared/analytics-search";
import { AnalyticsBreakdown } from "../tables/analytics-breakdown";
import { AnalyticsTrendChart } from "../trend/analytics-trend-chart";

type AnalyticsViewsProps = {
  view: AnalyticsView;
  onViewChange: (view: AnalyticsView) => void;
  /** The headline figure the overview's chart draws. */
  metric: AnalyticsMetric;
  range: AnalyticsDateRange;
  /** Undefined while the first report loads. */
  report: AnalyticsReport | undefined;
};

/**
 * The card under the headline figures: the trend with what stands out, or
 * the range broken down by driver, carrier, customer or lane. One view at a
 * time in the same frame, so switching never moves the page. On a wide
 * screen the card ends at the window's edge and a long table scrolls in it.
 */
export function AnalyticsViews({
  view,
  onViewChange,
  metric,
  range,
  report,
}: AnalyticsViewsProps) {
  return (
    <section
      aria-label="Report"
      className="bg-card text-card-foreground shadow-card flex min-w-0 flex-col overflow-clip rounded-2xl border lg:min-h-0 lg:flex-1"
    >
      <div className="flex min-w-0 shrink-0 items-center gap-3 border-b px-5">
        <ListCardTabs
          items={[
            { value: "overview", label: "Overview" },
            {
              value: "driver",
              label: "Drivers",
              count: report?.drivers.length,
            },
            {
              value: "carrier",
              label: "Carriers",
              count: report?.carriers.length,
            },
            {
              value: "customer",
              label: "Customers",
              count: report?.customers.length,
            },
            { value: "lane", label: "Lanes", count: report?.lanes.length },
          ]}
          label="Report views"
          onValueChange={onViewChange}
          value={view}
        />
      </div>
      {view === "overview" ? (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <AnalyticsTrendChart
            metric={metric}
            rangeFrom={range.from}
            summary={report?.summary}
            trend={report?.trend}
          />
          <AnalyticsInsightList report={report} />
        </div>
      ) : (
        // The table's header sticks to this area's top, not under the top bar.
        <ScrollArea viewportClassName="[--table-sticky-top:0px]">
          <AnalyticsBreakdown
            grouping={view}
            report={report}
            showMargin={Boolean(report?.summary.financials)}
          />
        </ScrollArea>
      )}
    </section>
  );
}
