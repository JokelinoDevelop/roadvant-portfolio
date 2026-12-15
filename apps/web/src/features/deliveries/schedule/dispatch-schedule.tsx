import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

import { localDay } from "../shared/board-days";
import { scheduleSpans } from "../shared/schedule-span";
import type { ScheduleSpan } from "../shared/schedule-span";
import {
  addDays,
  isNarrowed,
  isOnLoadAt,
  narrowSchedule,
  positionOnRange,
  scheduleRange,
  scheduleRows,
  spanDays,
} from "./schedule-grid";
import type {
  ScheduleNarrowing,
  ScheduleRange,
  ScheduleRow,
} from "./schedule-grid";
import { ScheduleGridView } from "./schedule-grid-view";
import { scheduleTones } from "./schedule-tones";
import { scheduleQueries } from "./schedule.queries";

/** The days the schedule shows: where they start and how many. */
export type ScheduleView = {
  /** The first day shown ("2026-12-04"); undefined is today. */
  from?: string;
  span: ScheduleSpan;
};

type DispatchScheduleProps = ScheduleView & {
  organizationId: string;
  /** What the header's search and Filter narrow the schedule to. */
  narrowing: ScheduleNarrowing;
  /** The applied filters as chips, under the toolbar while any apply. */
  activeFilters: ReactNode;
  onViewChange: (view: ScheduleView) => void;
  onOpenDelivery: (id: string) => void;
  /** Opens the dialog that gives a load a driver. */
  onAssignDriver: (id: string) => void;
};

const spanLabels: Record<ScheduleSpan, string> = { day: "Day", week: "Week" };

/**
 * The board over time: a row per driver, a bar per load from its first
 * window to its last, so who is free and when shows at a glance. Loads
 * nobody has yet sit on the first row. A week, or one day by the hour.
 */
export function DispatchSchedule({
  organizationId,
  from,
  span,
  narrowing,
  activeFilters,
  onViewChange,
  onOpenDelivery,
  onAssignDriver,
}: DispatchScheduleProps) {
  const timeZone = useOrganizationTimeZone();
  // Null during SSR and hydration: which day is today depends on the clock.
  const now = useNow(60_000);
  const today = now === null ? null : localDay(now, timeZone);
  const first = from ?? today;
  const days = spanDays(span);

  const schedule = useQuery({
    ...scheduleQueries.range(
      organizationId,
      first ?? "",
      first ? addDays(first, days - 1) : "",
      narrowing.customerId
    ),
    enabled: first !== null,
  });

  if (first === null || now === null) {
    return <ScheduleSkeleton />;
  }

  const range = scheduleRange(first, span, timeZone);
  const narrowed = isNarrowed(narrowing);

  const rows = schedule.data
    ? scheduleRows(narrowSchedule(schedule.data, narrowing), range, narrowed)
    : null;

  // Today stays out of the URL, so the page follows the calendar overnight.
  const show = (day: string, nextSpan: ScheduleSpan) =>
    onViewChange({ from: day === today ? undefined : day, span: nextSpan });

  return (
    <section
      aria-label="Schedule"
      className="bg-card text-card-foreground shadow-card flex min-w-0 flex-col overflow-clip rounded-2xl border lg:min-h-0"
    >
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b px-5 py-2.5">
        <div className="flex items-center gap-1">
          <Button
            aria-label={span === "day" ? "The day before" : "Earlier days"}
            onClick={() => show(addDays(first, -days), span)}
            size="icon-sm"
            variant="outline"
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            disabled={first === today}
            onClick={() => onViewChange({ span })}
            size="sm"
            variant="outline"
          >
            Today
          </Button>
          <Button
            aria-label={span === "day" ? "The day after" : "Later days"}
            onClick={() => show(addDays(first, days), span)}
            size="icon-sm"
            variant="outline"
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <h2 className="text-sm font-medium">{rangeLabel(first, span)}</h2>
        {/* Narrowed, the rows no longer say who else is free. */}
        {rows && !narrowed ? (
          <FreeDrivers now={now} range={range} rows={rows} />
        ) : null}
        <ToggleGroup
          aria-label="Time shown"
          className="ml-auto"
          onValueChange={(values) => {
            const next = scheduleSpans.find((option) => option === values[0]);

            if (next) {
              show(first, next);
            }
          }}
          value={[span]}
          variant="segmented"
        >
          {scheduleSpans.map((option) => (
            <ToggleGroupItem key={option} value={option}>
              {spanLabels[option]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {activeFilters}
      {schedule.isError && !schedule.data ? (
        <p className="px-5 py-10 text-center text-sm" role="alert">
          Couldn&apos;t load the schedule.{" "}
          <Button
            onClick={() => schedule.refetch()}
            size="xs"
            type="button"
            variant="link"
          >
            Try again
          </Button>
        </p>
      ) : null}
      {rows?.length === 0 ? (
        <p className="text-muted-foreground px-5 py-10 text-center text-sm">
          No loads or drivers match on these days.
        </p>
      ) : null}
      {rows && rows.length > 0 ? (
        <ScrollArea>
          <ScheduleGridView
            live={!narrowed}
            now={now}
            onAssignDriver={onAssignDriver}
            onOpenDay={(day) => show(day, "day")}
            onOpenDelivery={onOpenDelivery}
            organizationId={organizationId}
            range={range}
            rows={rows}
            timeZone={timeZone}
          />
        </ScrollArea>
      ) : null}
      {schedule.isPending ? <ScheduleRowsSkeleton /> : null}
      <ScheduleLegend />
    </section>
  );
}

/** Calendar days carry no zone: read as UTC midnights. */
function formatDay(day: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-US", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

/** "Dec 4 – Dec 10" for a week, "Friday, December 4" for a day. */
function rangeLabel(first: string, span: ScheduleSpan) {
  if (span === "day") {
    return formatDay(first, { day: "numeric", month: "long", weekday: "long" });
  }

  const last = addDays(first, spanDays(span) - 1);
  const short = { day: "numeric", month: "short" } as const;

  return `${formatDay(first, short)} – ${formatDay(last, short)}`;
}

type FreeDriversProps = {
  rows: ScheduleRow[];
  range: ScheduleRange;
  now: number;
};

/** "6 of 20 drivers free now", while the days shown include now. */
function FreeDrivers({ rows, range, now }: FreeDriversProps) {
  const drivers = rows.filter(({ kind }) => kind === "driver");

  if (positionOnRange(now, range) === null || drivers.length === 0) {
    return null;
  }

  const free = drivers.filter((row) => !isOnLoadAt(row, now)).length;

  return (
    <p className="text-muted-foreground text-sm">
      {free} of {drivers.length} drivers free now
    </p>
  );
}

const legend = [
  { label: "Assigned", state: "assigned" },
  { label: "Waiting for the driver", state: "offered" },
  { label: "Needs a driver", state: "unassigned" },
  { label: "Running late", state: "running_late" },
  { label: "Late", state: "late" },
  { label: "Delivered", state: "delivered" },
] as const;

function ScheduleLegend() {
  return (
    <ul className="text-muted-foreground mt-auto flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t px-5 py-2 text-xs">
      {legend.map(({ label, state }) => (
        <li className="flex items-center gap-1.5" key={label}>
          <span
            aria-hidden="true"
            className={cn("h-3 w-5 rounded border", scheduleTones[state].block)}
          />
          {label}
        </li>
      ))}
    </ul>
  );
}

function ScheduleRowsSkeleton() {
  return (
    <div aria-label="Loading the schedule" className="grid gap-3 p-5">
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton className="h-9" key={index} />
      ))}
    </div>
  );
}

function ScheduleSkeleton() {
  return (
    <section
      aria-label="Schedule"
      className="bg-card shadow-card rounded-2xl border"
    >
      <ScheduleRowsSkeleton />
    </section>
  );
}
