import { Link } from "@tanstack/react-router";
import type { CellContext } from "@tanstack/react-table";
import type { CSSProperties } from "react";

import { formatPercent } from "@/lib/metric-format";
import { cn } from "@/lib/utils";
import { getInitials } from "@/utils/get-initials";

import type { AnalyticsDriverRow } from "../analytics.types";
import { onTimeTone, onTimeToneChip } from "../shared/on-time-tone";

type NameCellProps = { name: string };

/** A row's name behind its initials, so long lists scan by shape. */
export function NameCell({ name }: NameCellProps) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden="true"
        className="bg-muted text-muted-foreground text-2xs flex size-6 shrink-0 items-center justify-center rounded-full font-medium"
      >
        {getInitials(name)}
      </span>
      <span className="truncate font-medium">{name}</span>
    </span>
  );
}

type DriverNameCellProps = {
  row: Pick<AnalyticsDriverRow, "name" | "rosterDriverId">;
};

/** A driver on the organization's roster links to their page. */
export function DriverNameCell({ row }: DriverNameCellProps) {
  if (row.rosterDriverId === null) {
    return <NameCell name={row.name} />;
  }

  return (
    <Link
      className="min-w-0 underline-offset-4 hover:underline"
      params={{ rosterDriverId: row.rosterDriverId }}
      to="/drivers/$rosterDriverId"
    >
      <NameCell name={row.name} />
    </Link>
  );
}

type RecordNameCellProps = { id: string; name: string };

/** A customer's name, linking to their page. */
export function CustomerNameCell({ id, name }: RecordNameCellProps) {
  return (
    <Link
      className="min-w-0 underline-offset-4 hover:underline"
      params={{ customerId: id }}
      to="/customers/$customerId"
    >
      <NameCell name={name} />
    </Link>
  );
}

/** A carrier's name, linking to their page. */
export function CarrierNameCell({ id, name }: RecordNameCellProps) {
  return (
    <Link
      className="min-w-0 underline-offset-4 hover:underline"
      params={{ carrierId: id }}
      to="/carriers/$carrierId"
    >
      <NameCell name={name} />
    </Link>
  );
}

/**
 * Completed loads with a bar against the busiest row in the table, so the
 * leaders read before the numbers do.
 */
export function LoadsCell<TRow extends { completed: number }>({
  row,
  table,
}: CellContext<TRow, unknown>) {
  const max = Math.max(
    ...table.getCoreRowModel().rows.map((item) => item.original.completed),
    1
  );

  return (
    <span className="flex items-center justify-end gap-2">
      <span
        aria-hidden="true"
        className="bg-track hidden h-1.5 w-14 overflow-hidden rounded-full sm:block"
        // SAFETY: CSS custom properties are valid style keys that React's
        // CSSProperties type does not list.
        style={
          {
            "--share": `${(row.original.completed / max) * 100}%`,
          } as CSSProperties
        }
      >
        <span className="bg-chart-1 block h-full w-(--share) rounded-full" />
      </span>
      <span className="w-6 tabular-nums">{row.original.completed}</span>
    </span>
  );
}

type OnTimeCellProps = { percent: number | null };

/** The rate in a pill tinted by its band; the number itself carries meaning. */
export function OnTimeCell({ percent }: OnTimeCellProps) {
  const tone = onTimeTone(percent);

  if (!tone) {
    return (
      <span className="text-subtle-foreground">{formatPercent(percent)}</span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex rounded-full px-1.5 py-px text-xs font-medium tabular-nums",
        onTimeToneChip[tone]
      )}
    >
      {formatPercent(percent)}
    </span>
  );
}
