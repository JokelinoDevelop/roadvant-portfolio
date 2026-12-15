/*
 * Where the appointment-window bar draws its marks and labels, as
 * percentages of the bar's width. Pure, so the rules for a window far from
 * "now" can be tested without rendering.
 */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** How far past the window the axis still stretches to show an instant. */
const MIN_REACH_MS = 6 * HOUR_MS;
/** Closer than this, two labels would print over each other. */
const MIN_LABEL_GAP = 28;
/** Labels with a date are about half as wide again. */
const MIN_DATED_LABEL_GAP = 42;
/** Within this distance of an end, a label aligns inward, not centred. */
const EDGE_ZONE = 14;

export type WindowBarMark = {
  position: number;
  /** Too far from the window for the axis: drawn at the bar's end instead. */
  clamped: boolean;
};

export type WindowBarLabelKind = "start" | "end" | "window" | "arrival";

export type WindowBarLabel = {
  /** `window` is start and end in one label, when they would collide. */
  kind: WindowBarLabelKind;
  position: number;
  /** Which side of the label sits on `position`. */
  align: "start" | "center" | "end";
};

export type WindowBarLayout = {
  band: { left: number; width: number };
  now: WindowBarMark | null;
  arrival: WindowBarMark | null;
  /** The labels under the bar, never two in the same place. */
  labels: WindowBarLabel[];
  /** The window ended more than a day ago: labels carry the date too. */
  showDates: boolean;
};

type WindowBarInstants = {
  startMs: number;
  endMs: number;
  nowMs: number | null;
  arrivalMs: number | null;
};

/**
 * Lays out the window, "Now" and the expected arrival on one axis. The axis
 * follows the window: an instant within reach of it (twice the window's
 * length, at least 6 hours) stretches the axis, a farther one is clamped to
 * the bar's end so a window weeks old keeps its width. Start and end merge
 * into one label when they would collide, and an arrival label that would
 * collide is left to its dot.
 */
export function appointmentWindowLayout({
  startMs,
  endMs,
  nowMs,
  arrivalMs,
}: WindowBarInstants): WindowBarLayout {
  const reachMs = Math.max((endMs - startMs) * 2, MIN_REACH_MS);
  const withinReach = (ms: number) =>
    ms >= startMs - reachMs && ms <= endMs + reachMs;

  const axis = timeAxis(
    [startMs, endMs, nowMs, arrivalMs].filter(
      (ms): ms is number => ms !== null && withinReach(ms)
    )
  );

  const mark = (ms: number | null): WindowBarMark | null => {
    if (ms === null) {
      return null;
    }

    if (withinReach(ms)) {
      return { clamped: false, position: axis.position(ms) };
    }

    return { clamped: true, position: ms < startMs ? 0 : 100 };
  };

  const showDates = nowMs !== null && nowMs - endMs > DAY_MS;
  const minGap = showDates ? MIN_DATED_LABEL_GAP : MIN_LABEL_GAP;
  const left = axis.position(startMs);
  const right = axis.position(endMs);
  const arrival = mark(arrivalMs);

  const windowLabels: Omit<WindowBarLabel, "align">[] =
    right - left < minGap
      ? [{ kind: "window", position: (left + right) / 2 }]
      : [
          { kind: "start", position: left },
          { kind: "end", position: right },
        ];

  const arrivalOutsideWindow =
    arrivalMs !== null && arrival && (arrivalMs < startMs || arrivalMs > endMs);

  const arrivalFits =
    arrivalOutsideWindow &&
    windowLabels.every(
      ({ position }) => Math.abs(position - arrival.position) >= minGap
    );

  const labels = [
    ...windowLabels,
    ...(arrivalFits && arrival
      ? [{ kind: "arrival" as const, position: arrival.position }]
      : []),
  ].map((label) => ({ ...label, align: alignAt(label.position) }));

  return {
    arrival,
    band: { left, width: right - left },
    labels,
    now: mark(nowMs),
    showDates,
  };
}

function alignAt(position: number): WindowBarLabel["align"] {
  if (position < EDGE_ZONE) {
    return "start";
  }

  return position > 100 - EDGE_ZONE ? "end" : "center";
}

/**
 * A linear axis covering every given instant with a margin, so the window,
 * "Now" and the arrival dot never sit on the edge.
 */
function timeAxis(instants: number[]) {
  const earliest = Math.min(...instants);
  const latest = Math.max(...instants);
  const margin = Math.max((latest - earliest) * 0.18, 15 * MINUTE_MS);
  const from = earliest - margin;
  const span = latest + margin - from;

  return { position: (ms: number) => ((ms - from) / span) * 100 };
}
