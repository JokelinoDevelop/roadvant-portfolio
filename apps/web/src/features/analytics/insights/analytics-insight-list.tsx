import { CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import type { AnalyticsReport } from "../analytics.types";
import { buildInsights } from "./analytics-insights";
import type { InsightTone } from "./analytics-insights";

const toneIcons = {
  good: CircleCheck,
  warning: TriangleAlert,
  neutral: Info,
} as const satisfies Record<InsightTone, LucideIcon>;

const toneClasses: Record<InsightTone, string> = {
  good: "bg-success-soft text-success-text",
  warning: "bg-warning-soft text-warning-text",
  neutral: "bg-accent text-foreground/80",
};

type AnalyticsInsightListProps = {
  /** Undefined while the first report loads. */
  report: AnalyticsReport | undefined;
};

/**
 * Up to three findings from the report, beside the trend: what happened,
 * then the figures behind it. Nothing when the report has none.
 */
export function AnalyticsInsightList({ report }: AnalyticsInsightListProps) {
  const insights = report ? buildInsights(report) : null;

  if (insights?.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="What stands out"
      className="border-border-soft flex min-h-0 shrink-0 flex-col gap-3 border-t px-5 pt-4 pb-4 lg:w-88 lg:overflow-y-auto lg:border-t-0 lg:border-l"
    >
      <h2 className="text-base font-semibold">What stands out</h2>
      {insights ? (
        <ul className="grid gap-4">
          {insights.map((insight) => {
            const Icon = toneIcons[insight.tone];

            return (
              <li className="flex items-start gap-3" key={insight.id}>
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-md",
                    toneClasses[insight.tone]
                  )}
                >
                  <Icon className="size-3.5" />
                </span>
                <div className="text-control grid min-w-0 gap-0.5 pt-0.5">
                  <h3 className="font-medium">{insight.title}</h3>
                  <p className="text-muted-foreground">{insight.body}</p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="grid gap-4">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      )}
    </section>
  );
}
