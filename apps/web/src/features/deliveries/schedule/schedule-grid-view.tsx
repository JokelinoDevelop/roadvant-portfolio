import { Plus } from "lucide-react";
import { useState } from "react";
import type { CSSProperties } from "react";

import { StatusDot } from "@/components/app/status-badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { getInitials } from "@/utils/get-initials";

import { boardDayLabel, localDay } from "../shared/board-days";
import { ScheduleBarButton } from "./schedule-bar";
import {
  isOnLoadAt,
  isWeekend,
  loadCount,
  positionOnRange,
} from "./schedule-grid";
import type { ScheduleRange, ScheduleRow } from "./schedule-grid";

/** One lane of bars, and the room above the first and under the last. */
const LANE_PX = 30;
const ROW_PADDING_PX = 14;

/** Loads without a driver stay pinned while this many lanes hold them. */
const PINNED_LANES = 3;

const gridColumns = "grid grid-cols-[minmax(9rem,13rem)_minmax(40rem,1fr)]";

// Stays put while the days scroll sideways on a narrow screen.
const driverColumn = "bg-card sticky left-0 z-[2] border-r";

type ScheduleGridViewProps = {
  rows: ScheduleRow[];
  range: ScheduleRange;
  /** False while the rows are narrowed: they no longer hold every load. */
  live: boolean;
  now: number;
  timeZone: string;
  organizationId: string;
  onOpenDelivery: (id: string) => void;
  onAssignDriver: (id: string) => void;
  /** Opens one day of a week by the hour. */
  onOpenDay: (day: string) => void;
};

/**
 * The schedule's rows under its header of days or hours. Loads nobody has
 * stay pinned under the header, so they are in view beside any driver.
 */
export function ScheduleGridView({
  rows,
  range,
  live,
  now,
  timeZone,
  organizationId,
  onOpenDelivery,
  onAssignDriver,
  onOpenDay,
}: ScheduleGridViewProps) {
  const [showAllUnassigned, setShowAllUnassigned] = useState(false);
  const today = localDay(now, timeZone);
  const nowPercent = positionOnRange(now, range);

  return (
    <div className="min-w-fit">
      <div
        className={cn(
          gridColumns,
          "bg-card text-muted-foreground sticky top-0 z-20 h-9 border-b text-xs font-medium"
        )}
      >
        <div className={cn(driverColumn, "flex items-center px-5")}>Driver</div>
        <div className="relative">
          {range.columns.map((column, index) => (
            <ColumnHeading
              column={column}
              first={index === 0}
              key={column.startMs}
              now={now}
              onOpenDay={onOpenDay}
              span={range.span}
              timeZone={timeZone}
              today={today}
            />
          ))}
          {nowPercent === null ? null : (
            <span
              aria-hidden="true"
              className="bg-primary absolute -bottom-1 left-(--now) size-[7px] -translate-x-1/2 rounded-full"
              style={
                // SAFETY: React types style keys as CSS properties; a custom property is valid CSS.
                { "--now": `${nowPercent}%` } as CSSProperties
              }
            />
          )}
        </div>
      </div>
      <ul>
        {rows.map((row) => {
          const unassigned = row.kind === "unassigned";
          const collapsible = unassigned && row.lanes.length > PINNED_LANES;

          const lanes =
            collapsible && !showAllUnassigned
              ? row.lanes.slice(0, PINNED_LANES)
              : row.lanes;

          return (
            <li
              className={cn(
                gridColumns,
                "border-b last:border-b-0",
                // Opened in full it can outgrow the window, so it scrolls again.
                unassigned &&
                  lanes.length <= PINNED_LANES &&
                  "bg-card sticky top-9 z-10"
              )}
              key={row.key}
            >
              <div
                className={cn(
                  driverColumn,
                  "flex min-w-0 items-center gap-2.5 px-5 py-2"
                )}
              >
                <RowAvatar row={row} />
                <div className="grid min-w-0 gap-0.5">
                  <p
                    className={cn(
                      "text-control truncate font-medium",
                      unassigned && row.lanes.length > 0 && "text-warning-text"
                    )}
                    title={row.name}
                  >
                    {row.name}
                  </p>
                  <RowNote
                    now={live && nowPercent !== null ? now : null}
                    row={row}
                  />
                  {collapsible ? (
                    <button
                      aria-expanded={showAllUnassigned}
                      className="text-primary-text justify-self-start text-xs font-medium underline-offset-4 hover:underline"
                      onClick={() => setShowAllUnassigned((shown) => !shown)}
                      type="button"
                    >
                      {showAllUnassigned ? "Show fewer" : "Show all"}
                    </button>
                  ) : null}
                </div>
              </div>
              <div
                className="relative min-h-(--row-height)"
                // At least its lanes; the driver's two lines can make it taller.
                style={
                  // SAFETY: React types style keys as CSS properties; a custom property is valid CSS.
                  {
                    "--row-height": `${Math.max(lanes.length, 1) * LANE_PX + ROW_PADDING_PX}px`,
                  } as CSSProperties
                }
              >
                <TimelineBackdrop now={now} range={range} today={today} />
                {lanes.map((lane, laneIndex) =>
                  lane.map((bar) => (
                    <ScheduleBarButton
                      bar={bar}
                      key={bar.load.id}
                      now={now}
                      onAssignDriver={() => onAssignDriver(bar.load.id)}
                      onOpen={() => onOpenDelivery(bar.load.id)}
                      organizationId={organizationId}
                      timeZone={timeZone}
                      top={laneIndex * LANE_PX + ROW_PADDING_PX / 2}
                    />
                  ))
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type ColumnHeadingProps = {
  column: ScheduleRange["columns"][number];
  span: ScheduleRange["span"];
  first: boolean;
  today: string;
  now: number;
  timeZone: string;
  onOpenDay: (day: string) => void;
};

/** A week's day, which opens by the hour, or the hour a day's column begins. */
function ColumnHeading({
  column,
  span,
  first,
  today,
  now,
  timeZone,
  onOpenDay,
}: ColumnHeadingProps) {
  const place = cn(
    "absolute inset-y-0 left-(--left) flex w-(--width) items-center px-2.5",
    !first && "border-l"
  );

  const style =
    // SAFETY: React types style keys as CSS properties; a custom property is valid CSS.
    {
      "--left": `${column.leftPercent}%`,
      "--width": `${column.widthPercent}%`,
    } as CSSProperties;

  if (span === "day") {
    return (
      <div className={place} style={style}>
        {new Intl.DateTimeFormat("en-US", { hour: "numeric", timeZone }).format(
          column.startMs
        )}
      </div>
    );
  }

  const label = boardDayLabel(column.day, now, timeZone);

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            aria-label={`${label}, by the hour`}
            className={cn(
              place,
              "hover:text-foreground hover:bg-muted focus-visible:bg-muted cursor-pointer text-left outline-none",
              isWeekend(column.day) && "bg-muted/50",
              column.day === today &&
                "text-foreground bg-info-soft/60 hover:bg-info-soft font-semibold"
            )}
            onClick={() => onOpenDay(column.day)}
            style={style}
            type="button"
          />
        }
      >
        {label}
      </TooltipTrigger>
      <TooltipContent>See this day by the hour</TooltipContent>
    </Tooltip>
  );
}

type TimelineBackdropProps = {
  range: ScheduleRange;
  today: string;
  now: number;
};

/**
 * What sits behind a row's bars: the column lines, today and the weekend
 * tinted in a week, the time already gone dimmed, and the line at now.
 */
function TimelineBackdrop({ range, today, now }: TimelineBackdropProps) {
  const nowPercent = positionOnRange(now, range);
  const pastPercent = now > range.endMs ? 100 : (nowPercent ?? 0);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {range.columns.map((column, index) => (
        <div
          className={cn(
            "absolute inset-y-0 left-(--left) w-(--width)",
            index > 0 && "border-l",
            range.span === "week" && isWeekend(column.day) && "bg-muted/50",
            range.span === "week" && column.day === today && "bg-info-soft/30"
          )}
          key={column.startMs}
          style={
            // SAFETY: React types style keys as CSS properties; a custom property is valid CSS.
            {
              "--left": `${column.leftPercent}%`,
              "--width": `${column.widthPercent}%`,
            } as CSSProperties
          }
        />
      ))}
      {pastPercent > 0 ? (
        <div
          className="bg-foreground/[0.03] absolute inset-y-0 left-0 w-(--past)"
          style={
            // SAFETY: React types style keys as CSS properties; a custom property is valid CSS.
            { "--past": `${pastPercent}%` } as CSSProperties
          }
        />
      ) : null}
      {nowPercent === null ? null : (
        <div
          className="bg-primary absolute inset-y-0 left-(--now) w-px"
          style={
            // SAFETY: React types style keys as CSS properties; a custom property is valid CSS.
            { "--now": `${nowPercent}%` } as CSSProperties
          }
        />
      )}
    </div>
  );
}

const avatar =
  "text-2xs inline-grid size-[26px] shrink-0 place-items-center rounded-full font-semibold";

/** Initials, as on the list; the dashed circle is the list's "no driver yet". */
function RowAvatar({ row }: { row: ScheduleRow }) {
  if (row.kind === "unassigned") {
    return (
      <span
        aria-hidden="true"
        className={cn(
          avatar,
          "border-input-strong text-muted-foreground border border-dashed"
        )}
      >
        <Plus className="size-3" />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(avatar, "bg-accent text-muted-foreground")}
    >
      {getInitials(row.name)}
    </span>
  );
}

function loads(count: number) {
  return `${count} ${count === 1 ? "load" : "loads"}`;
}

type RowNoteProps = {
  row: ScheduleRow;
  /** Null while the rows cannot say who is free now: other days, or narrowed. */
  now: number | null;
};

/**
 * Under a driver's name: whether they are free or on a load right now, and
 * how many loads the days shown hold for them.
 */
function RowNote({ row, now }: RowNoteProps) {
  const count = loadCount(row);
  const note = "text-muted-foreground flex items-center gap-1.5 text-xs";

  if (row.kind === "unassigned") {
    return (
      <p className={note}>
        {count === 0 ? "Every load has a driver" : loads(count)}
      </p>
    );
  }

  // Other days, a narrowed schedule or a carrier's row: only what it holds.
  if (now === null || row.kind === "outside") {
    return <p className={note}>{count === 0 ? "No loads" : loads(count)}</p>;
  }

  if (count === 0) {
    return (
      <p className={note}>
        <StatusDot tone="on-time" />
        Free
      </p>
    );
  }

  if (isOnLoadAt(row, now)) {
    return (
      <p className={note}>
        <StatusDot tone="accent" />
        <span className="truncate">
          On a load{count > 1 ? ` · ${count - 1} more` : ""}
        </span>
      </p>
    );
  }

  return (
    <p className={note}>
      <StatusDot tone="on-time" />
      <span className="truncate">Free now · {loads(count)}</span>
    </p>
  );
}
