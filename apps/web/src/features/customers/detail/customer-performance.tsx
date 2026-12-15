import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";

import { KpiTile, KpiTiles } from "@/components/app/kpi-tile";
import { DataTableError } from "@/components/table/data-table-error";
import { TableControlValue } from "@/components/table/table-control-value";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AnalyticsDateRange } from "@/features/analytics/analytics.types";
import { formatDateInZone } from "@/lib/date-formatting";
import { formatMinutes, formatPercent } from "@/lib/metric-format";
import { formatCompactMoney, formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

import { customersQueries } from "../customers.queries";
import type { CustomerPerformance as Performance } from "../customers.types";
import {
  customerPerformancePeriodLabels,
  customerPerformancePeriods,
} from "../shared/customer-performance-period";
import { customerLoadsCount } from "./customer-loads";

const periodItems = customerPerformancePeriods.map((period) => ({
  value: period,
  label: customerPerformancePeriodLabels[period],
}));

type CustomerPerformanceProps = {
  organizationId: string;
  customerId: string;
  /** The chosen period's dates; null is all-time. */
  range: AnalyticsDateRange | null;
};

/**
 * The customer's numbers, heading its overview: loads under way now, then
 * how the period's loads went, computed live by the API. The period is in
 * the URL.
 */
export function CustomerPerformance({
  organizationId,
  customerId,
  range,
}: CustomerPerformanceProps) {
  const { period } = useSearch({ from: "/_protected/customers/$customerId" });
  const navigate = useNavigate({ from: "/customers/$customerId" });

  const { data, error, isError, isPending, isPlaceholderData, refetch } =
    useQuery(customersQueries.performance(organizationId, customerId, range));

  // The Loads tab's "Now and next" count, so the two always agree.
  const activeLoads = useQuery(
    customerLoadsCount(organizationId, customerId, "current")
  );

  const footer = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-muted-foreground text-meta">
        {data?.range
          ? `Loads created ${formatCalendarDate(data.range.from)} – ${formatCalendarDate(data.range.to)}`
          : "Every load with this customer"}
      </p>
      <Select
        items={periodItems}
        onValueChange={(next) => {
          if (next !== null) {
            void navigate({
              resetScroll: false,
              search: (previous) => ({ ...previous, period: next }),
            });
          }
        }}
        value={period}
      >
        <SelectTrigger aria-label="Period" size="sm" variant="filter">
          <SelectValue>
            <TableControlValue label="Period">
              {customerPerformancePeriodLabels[period]}
            </TableControlValue>
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {periodItems.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  if (isError && !data) {
    return (
      <div className="bg-card shadow-card grid gap-4 rounded-2xl border px-6 py-5">
        <DataTableError
          description="Check your connection and try loading this customer's numbers again."
          error={error}
          onRetry={() => {
            void refetch();
          }}
          title="Couldn't load performance"
        />
        {footer}
      </div>
    );
  }

  return (
    <KpiTiles
      className={cn(
        "transition-opacity duration-200",
        isPlaceholderData && "opacity-50"
      )}
      columns={5}
      footer={footer}
    >
      <KpiTile
        detail={
          activeLoads.data !== undefined && activeLoads.data > 0 ? (
            <Link
              className="text-primary-text underline-offset-4 hover:underline"
              from="/customers/$customerId"
              search={(previous) => ({
                ...previous,
                loads: "current",
                page: 1,
                tab: "loads",
              })}
              to="."
            >
              See them
            </Link>
          ) : (
            "Under way or planned"
          )
        }
        label="Active loads"
        loading={activeLoads.isPending}
        value={activeLoads.data ?? "—"}
      />
      <KpiTile
        detail={data ? `${data.loads.completed} completed` : null}
        label="Loads"
        loading={isPending}
        value={data?.loads.total}
      />
      <KpiTile
        detail={data ? onTimeDetail(data) : null}
        label="Pickups on time"
        loading={isPending}
        value={data ? formatPercent(data.pickup.onTimePercent) : null}
      />
      <KpiTile
        detail={data ? detentionDetail(data.detention) : null}
        label="Detention charged"
        loading={isPending}
        value={data ? moneyTotal(data.detention) : null}
      />
      <KpiTile
        detail={data ? revenueDetail(data) : null}
        label="Revenue"
        loading={isPending}
        value={data ? moneyTotal(data.revenue) : null}
      />
    </KpiTiles>
  );
}

/** "Nov 1, 2026" for a calendar date (YYYY-MM-DD), which has no zone of its own. */
function formatCalendarDate(date: string) {
  return formatDateInZone(`${date}T00:00:00Z`, "UTC");
}

/**
 * Per-currency totals side by side; amounts in different currencies never
 * add up. From $10,000 they shorten to "$11.7K" so the tile holds them.
 */
function moneyTotal(totals: { amountCents: number; currency: string }[]) {
  return totals.length === 0
    ? "—"
    : totals
        .map(({ amountCents, currency }) =>
          amountCents >= 1_000_000
            ? formatCompactMoney(amountCents, currency)
            : formatMoney(amountCents, currency)
        )
        .join(" + ");
}

/** The drop-off rate beside the pickup one, and the dwell at each. */
function onTimeDetail({ dropoff, pickup }: Performance) {
  if (pickup.onTimePercent === null && dropoff.onTimePercent === null) {
    return "No completed stops yet";
  }

  return `Drop-offs ${formatPercent(dropoff.onTimePercent)} · on site ${formatMinutes(pickup.averageDwellMinutes)} and ${formatMinutes(dropoff.averageDwellMinutes)}`;
}

/** Which completed loads the revenue comes from, and how many had no rate. */
function revenueDetail({ revenue, loads }: Performance) {
  const rated = revenue.reduce((sum, total) => sum + total.loads, 0);

  if (loads.completed === 0) {
    return "No completed loads yet";
  }

  if (rated === loads.completed) {
    return rated === 1
      ? "From 1 completed load"
      : `From ${rated} completed loads`;
  }

  return `From ${rated} of ${loads.completed} completed loads; the rest have no rate`;
}

function detentionDetail(detention: Performance["detention"]) {
  const count = detention.reduce((sum, total) => sum + total.count, 0);

  return count === 1 ? "1 charge, not waived" : `${count} charges, not waived`;
}
