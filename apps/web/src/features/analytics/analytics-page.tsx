import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";

import { listPageClasses } from "@/components/app/list-card";
import { TopBar } from "@/components/app/top-bar";
import { DataTableError } from "@/components/table/data-table-error";
import { NotOnTeamState } from "@/features/team/teams/not-on-team-state";
import { TeamCustomersNote } from "@/features/team/teams/team-customers-note";
import { useCustomerAccess } from "@/features/team/teams/use-customer-access";
import { cn } from "@/lib/utils";

import { AnalyticsEmptyState } from "./analytics-empty-state";
import { analyticsQueries } from "./analytics.queries";
import type { AnalyticsDateRange } from "./analytics.types";
import { AnalyticsKpis } from "./kpis/analytics-kpis";
import { AnalyticsHeader } from "./range/analytics-header";
import { resolveAnalyticsRange } from "./shared/analytics-range";
import type { AnalyticsMetric, AnalyticsView } from "./shared/analytics-search";
import { AnalyticsViews } from "./views/analytics-views";

type AnalyticsPageProps = {
  /** The range the route loader fetched; null when the loader could not. */
  loadedRange: AnalyticsDateRange | null;
  organizationId: string;
  timeZone: string;
};

export function AnalyticsPage({
  loadedRange,
  organizationId,
  timeZone,
}: AnalyticsPageProps) {
  const search = useSearch({ from: "/_protected/analytics/" });
  const navigate = useNavigate({ from: "/analytics/" });

  const range =
    loadedRange ?? resolveAnalyticsRange(search, timeZone, new Date());

  const query = useQuery(analyticsQueries.report(organizationId, range));
  const report = query.data;

  const { onNoTeam, restricted } = useCustomerAccess(organizationId);

  // A headline figure always leads to its chart, which the overview holds.
  const showMetric = (metric: AnalyticsMetric) => {
    void navigate({
      replace: true,
      resetScroll: false,
      search: (previous) => ({ ...previous, metric, view: "overview" }),
    });
  };

  const showView = (view: AnalyticsView) => {
    void navigate({
      replace: true,
      resetScroll: false,
      search: (previous) => ({ ...previous, view }),
    });
  };

  if (onNoTeam) {
    return (
      <>
        <TopBar />
        <NotOnTeamState />
      </>
    );
  }

  return (
    // On a wide screen the page is exactly the window: the views card takes
    // the height left and scrolls inside, so switching a view or a figure
    // never moves the page. A window too short for a useful chart scrolls.
    <div className={cn(listPageClasses.page, "lg:min-h-[42rem]")}>
      <TopBar />
      <div className={listPageClasses.body}>
        <AnalyticsHeader
          range={range}
          report={report}
          search={search}
          timeZone={timeZone}
        />
        {restricted ? <TeamCustomersNote /> : null}
        {query.isError && !report ? (
          <DataTableError
            title="Unable to load analytics"
            description="Try loading the report again."
            error={query.error}
            onRetry={() => {
              void query.refetch();
            }}
          />
        ) : (
          <div
            aria-busy={query.isPlaceholderData}
            className={cn(
              "flex min-h-0 flex-1 flex-col gap-4 transition-opacity duration-200",
              query.isPlaceholderData && "opacity-50"
            )}
          >
            {report && report.summary.deliveries.completed === 0 ? (
              <AnalyticsEmptyState
                deliveries={report.summary.deliveries}
                preset={search.range}
              />
            ) : (
              <>
                <AnalyticsKpis
                  metric={search.view === "overview" ? search.metric : null}
                  onMetricChange={showMetric}
                  summary={report?.summary}
                />
                <AnalyticsViews
                  metric={search.metric}
                  onViewChange={showView}
                  range={range}
                  report={report}
                  view={search.view}
                />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
