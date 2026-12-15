import { Temporal } from "@js-temporal/polyfill";

import type { ScheduleSpan } from "../shared/schedule-span";
import type { Schedule, ScheduledLoad } from "./schedule.queries";

const SPAN_DAYS: Record<ScheduleSpan, number> = { day: 1, week: 7 };

/** How many days a span shows, which is also how far its arrows move. */
export function spanDays(span: ScheduleSpan) {
  return SPAN_DAYS[span];
}

/** A day by the hour is cut into columns of this many hours of the clock. */
const HOURS_PER_COLUMN = 3;

/** "2026-12-04" moved by `count` calendar days. */
export function addDays(day: string, count: number) {
  return Temporal.PlainDate.from(day).add({ days: count }).toString();
}

/** Saturday or Sunday. */
export function isWeekend(day: string) {
  return Temporal.PlainDate.from(day).dayOfWeek >= 6;
}

/** The instant `day` begins on the calendar of `timeZone`. */
function dayStartMs(day: string, timeZone: string) {
  return Temporal.PlainDate.from(day).toZonedDateTime(timeZone)
    .epochMilliseconds;
}

export type ScheduleColumn = {
  /** The day the column is, or is part of ("2026-12-04"). */
  day: string;
  /** The instant the column begins. */
  startMs: number;
  /** Where the column begins on the range, in percent. */
  leftPercent: number;
  widthPercent: number;
};

export type ScheduleRange = {
  span: ScheduleSpan;
  startMs: number;
  endMs: number;
  /** A week's days, or the hours of one day, three at a time. */
  columns: ScheduleColumn[];
};

/** Where each column of the range begins, earliest first. */
function columnStarts(from: string, span: ScheduleSpan, timeZone: string) {
  if (span === "week") {
    return Array.from({ length: SPAN_DAYS.week }, (_, index) => {
      const day = addDays(from, index);

      return { day, startMs: dayStartMs(day, timeZone) };
    });
  }

  const date = Temporal.PlainDate.from(from);

  // Hours of the wall clock, so the labels stay 12, 3, 6… on a day the
  // clocks change; the column that holds the change is the odd one out.
  return Array.from({ length: 24 / HOURS_PER_COLUMN }, (_, index) => ({
    day: from,
    startMs: date.toZonedDateTime({
      plainTime: new Temporal.PlainTime(index * HOURS_PER_COLUMN),
      timeZone,
    }).epochMilliseconds,
  }));
}

/**
 * The time from `from` on the calendar of `timeZone`, cut into columns with
 * each one's share of the range. Shares are measured, not assumed equal: a
 * day the clocks change is an hour shorter or longer.
 */
export function scheduleRange(
  from: string,
  span: ScheduleSpan,
  timeZone: string
): ScheduleRange {
  const startMs = dayStartMs(from, timeZone);
  const endMs = dayStartMs(addDays(from, SPAN_DAYS[span]), timeZone);
  const spanMs = endMs - startMs;
  const starts = columnStarts(from, span, timeZone);

  const columns = starts.map(({ day, startMs: columnStart }, index) => {
    const columnEnd = starts[index + 1]?.startMs ?? endMs;

    return {
      day,
      leftPercent: ((columnStart - startMs) / spanMs) * 100,
      startMs: columnStart,
      widthPercent: ((columnEnd - columnStart) / spanMs) * 100,
    };
  });

  return { columns, endMs, span, startMs };
}

/** Where `instant` sits on the range, in percent; null outside it. */
export function positionOnRange(instant: number, range: ScheduleRange) {
  if (instant < range.startMs || instant > range.endMs) {
    return null;
  }

  return ((instant - range.startMs) / (range.endMs - range.startMs)) * 100;
}

export type ScheduleBar = {
  load: ScheduledLoad;
  /**
   * The room the load keeps on its lane: its time on the road, or its label
   * where that is wider, so a short load can still be read.
   */
  leftPercent: number;
  widthPercent: number;
  /** The load's own time inside that room, in percent of the room. */
  blockLeftPercent: number;
  blockWidthPercent: number;
  /** The load began before the first day shown. */
  startsBefore: boolean;
  /** The load runs past the last day shown. */
  endsAfter: boolean;
};

export type ScheduleRow = {
  key: string;
  kind: "unassigned" | "driver" | "outside";
  name: string;
  /** Loads that overlap in time sit on separate lanes, earliest lane first. */
  lanes: ScheduleBar[][];
};

/** The share of the range a load number and a lane need to be read. */
const LABEL_PERCENT = 18;

function toBar(load: ScheduledLoad, range: ScheduleRange): ScheduleBar | null {
  const start = Date.parse(load.startAt);
  const end = Math.max(Date.parse(load.endAt), start);

  if (end < range.startMs || start >= range.endMs) {
    return null;
  }

  const spanMs = range.endMs - range.startMs;
  const from = Math.max(start, range.startMs);
  const to = Math.min(end, range.endMs);
  const timeLeft = ((from - range.startMs) / spanMs) * 100;
  const timeWidth = ((to - from) / spanMs) * 100;
  const widthPercent = Math.max(timeWidth, LABEL_PERCENT);
  // A short load at the end of the range keeps its label on the left.
  const leftPercent = Math.min(timeLeft, 100 - widthPercent);

  return {
    blockLeftPercent: ((timeLeft - leftPercent) / widthPercent) * 100,
    blockWidthPercent: (timeWidth / widthPercent) * 100,
    endsAfter: end > range.endMs,
    leftPercent,
    load,
    startsBefore: start < range.startMs,
    widthPercent,
  };
}

/** Each bar on the first lane where it does not cover the one before it. */
function packLanes(bars: ScheduleBar[]) {
  const lanes: ScheduleBar[][] = [];

  for (const bar of bars) {
    const lane = lanes.find((candidate) => {
      const last = candidate.at(-1);

      return (
        last === undefined ||
        last.leftPercent + last.widthPercent <= bar.leftPercent
      );
    });

    if (lane) {
      lane.push(bar);
    } else {
      lanes.push([bar]);
    }
  }

  return lanes;
}

const UNASSIGNED_KEY = "unassigned";

function rowKeyOf({ assignment }: ScheduledLoad) {
  if (assignment.kind === "driver") {
    return `driver:${assignment.rosterDriverId}`;
  }

  return assignment.kind === "outside"
    ? `outside:${assignment.name ?? ""}`
    : UNASSIGNED_KEY;
}

/**
 * The schedule's rows: loads without a driver first, then every driver on
 * the roster by name whether or not they have a load (a free driver is the
 * point), then carriers and outside drivers by name.
 */
export function scheduleRows(
  schedule: Schedule,
  range: ScheduleRange,
  /** Narrowed, a row with nothing left to show is left out. */
  narrowed = false
): ScheduleRow[] {
  const bars = new Map<string, ScheduleBar[]>();
  const outside = new Map<string, string>();

  // The API sends the loads earliest first, which lane packing relies on.
  for (const load of schedule.data) {
    const bar = toBar(load, range);

    if (bar) {
      const key = rowKeyOf(load);

      bars.set(key, [...(bars.get(key) ?? []), bar]);

      if (load.assignment.kind === "outside") {
        outside.set(key, load.assignment.name ?? "Outside driver");
      }
    }
  }

  const lanesOf = (key: string) => packLanes(bars.get(key) ?? []);

  const unassigned: ScheduleRow = {
    key: UNASSIGNED_KEY,
    kind: "unassigned",
    lanes: lanesOf(UNASSIGNED_KEY),
    name: "Needs a driver",
  };

  return [
    ...(narrowed && unassigned.lanes.length === 0 ? [] : [unassigned]),
    ...schedule.drivers.map(({ id, name }) => ({
      key: `driver:${id}`,
      kind: "driver" as const,
      lanes: lanesOf(`driver:${id}`),
      name,
    })),
    ...[...outside]
      .toSorted(([, first], [, second]) => first.localeCompare(second))
      .map(([key, name]) => ({
        key,
        kind: "outside" as const,
        lanes: lanesOf(key),
        name,
      })),
  ];
}

export type ScheduleNarrowing = {
  /** Words from the search box; empty narrows nothing. */
  search: string;
  /** Only this driver of the organization's own. */
  rosterDriverId?: string;
  /** The loads are already one customer's: drivers without one are left out. */
  customerId?: string;
};

export function isNarrowed({
  search,
  rosterDriverId,
  customerId,
}: ScheduleNarrowing) {
  return (
    search.trim() !== "" ||
    rosterDriverId !== undefined ||
    customerId !== undefined
  );
}

/** Everything about a load the search box can find it by. */
function loadText(load: ScheduledLoad, driverName: string | undefined) {
  return [
    load.loadNumber,
    load.customer.name,
    load.origin?.city,
    load.origin?.region,
    load.destination?.city,
    load.destination?.region,
    load.assignment.kind === "outside" ? load.assignment.name : driverName,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** The driver of the organization's own a load sits with, if any. */
function driverIdOf({ assignment }: ScheduledLoad) {
  return assignment.kind === "driver" ? assignment.rosterDriverId : undefined;
}

/**
 * The schedule narrowed to what was searched for and filtered by: the loads
 * that match, and the drivers who match by name or run one of those loads.
 * A driver found by name keeps every load, so their week still reads whole.
 */
export function narrowSchedule(
  schedule: Schedule,
  narrowing: ScheduleNarrowing
): Schedule {
  if (!isNarrowed(narrowing)) {
    return schedule;
  }

  const words = narrowing.search.trim().toLowerCase();
  const names = new Map(schedule.drivers.map(({ id, name }) => [id, name]));

  const data = schedule.data.filter((load) => {
    const driverId = driverIdOf(load);

    return (
      (narrowing.rosterDriverId === undefined ||
        driverId === narrowing.rosterDriverId) &&
      loadText(load, driverId ? names.get(driverId) : undefined).includes(words)
    );
  });

  const withLoads = new Set(data.map(driverIdOf));
  // Searched by name alone, a free driver is still an answer.
  const byNameAlone = words !== "" && narrowing.customerId === undefined;

  const drivers = schedule.drivers.filter(
    ({ id, name }) =>
      (narrowing.rosterDriverId === undefined ||
        id === narrowing.rosterDriverId) &&
      (withLoads.has(id) ||
        (byNameAlone
          ? name.toLowerCase().includes(words)
          : words === "" && narrowing.customerId === undefined))
  );

  return { ...schedule, data, drivers };
}

/** How many loads a row holds in the range. */
export function loadCount({ lanes }: ScheduleRow) {
  return lanes.reduce((count, lane) => count + lane.length, 0);
}

/**
 * Whether the row's driver has a load on the truck at `now`. A load that is
 * on the road keeps the truck until it is closed, however long ago its last
 * window ended; one a driver has only been asked about does not count yet.
 */
export function isOnLoadAt({ lanes }: ScheduleRow, now: number) {
  return lanes.some((lane) =>
    lane.some(({ load }) => {
      const { assignment, status } = load;

      if (
        status === "completed" ||
        (assignment.kind === "driver" && assignment.state !== "confirmed") ||
        Date.parse(load.startAt) > now
      ) {
        return false;
      }

      return status === "active" || now <= Date.parse(load.endAt);
    })
  );
}
