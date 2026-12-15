import { Clock } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import type { AppointmentFields, AppointmentShape } from "./stop-window";
import {
  exactAppointment,
  firstComeAppointment,
  laterTime,
  readAppointment,
  timeWindowAppointment,
} from "./stop-window";

type WindowMode = "window" | "exact" | "fcfs";

const modes = [
  { id: "window", label: "Window", description: "Use a window" },
  { id: "exact", label: "Exact", description: "Use an exact appointment time" },
  { id: "fcfs", label: "FCFS", description: "First come, first served" },
] as const;

type StopWindowFieldProps = {
  stop: AppointmentFields;
  /** "Pickup" or "Drop-off", to name the time inputs. */
  stopName: string;
  /** The day times land on: the picked day, else the usual next one. */
  day: string;
  /** "MST", or "" until the stop has a zone. */
  zone: string;
  onChange: (fields: AppointmentFields) => void;
  labelledBy: string;
  /** Shown under the times, e.g. that no window was set before a send. */
  error: string | null;
  errorId: string;
  /**
   * The window may run past midnight: an end before its start is accepted,
   * and the caller puts it on the next day.
   */
  overnight?: boolean;
  /** Shown under the times when nothing is wrong, e.g. "Ends the next day". */
  note?: string | null;
};

/** A window being typed: kept here until both ends make a window. */
type WindowDraft = { start: string; end: string };

/** Why the typed ends make no window yet; null when they do, or one is missing. */
function windowProblem({ start, end }: WindowDraft, overnight: boolean) {
  if (start === "" || end === "") {
    return null;
  }

  if (end === start) {
    return overnight
      ? "The window ends when it starts."
      : "The window ends before it starts.";
  }

  return end < start && !overnight ? "The window ends before it starts." : null;
}

function modeOf(shape: AppointmentShape, chosen: WindowMode): WindowMode {
  if (shape.kind === "exact") {
    return "exact";
  }

  if (shape.kind === "fcfs") {
    return "fcfs";
  }

  return shape.kind === "window" ? "window" : chosen;
}

const timeInputClass =
  "bg-accent text-foreground focus-visible:ring-ring/40 h-7 w-[5.1rem] min-w-0 rounded-md px-1 text-control font-medium tabular-nums outline-none focus-visible:ring-3 [&::-webkit-calendar-picker-indicator]:hidden";

type FieldFrameProps = {
  invalid: boolean;
  zone: string;
  children: ReactNode;
};

/** The input-like box the times sit in, with the zone at its end. */
function FieldFrame({ invalid, zone, children }: FieldFrameProps) {
  return (
    <div
      className={cn(
        "border-input bg-background focus-within:border-ring focus-within:ring-ring/20 flex min-h-10 min-w-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm shadow-xs focus-within:ring-3",
        invalid &&
          "border-destructive-text ring-destructive-soft focus-within:border-destructive-text focus-within:ring-destructive-soft ring-3"
      )}
    >
      <Clock
        aria-hidden="true"
        className="text-muted-foreground size-4 shrink-0"
      />
      {children}
      <span className="flex-1" />
      {zone ? (
        <span className="bg-accent text-muted-foreground flex-none rounded-md px-1.75 py-0.5 text-xs font-medium">
          {zone}
        </span>
      ) : null}
    </div>
  );
}

/**
 * When the stop expects the truck, local to the stop: a window from one time
 * to another, one exact time, or first come, first served on the day.
 */
export function StopWindowField({
  stop,
  stopName,
  day,
  zone,
  onChange,
  labelledBy,
  error,
  errorId,
  overnight = false,
  note = null,
}: StopWindowFieldProps) {
  const invalid = error !== null;
  const shape = readAppointment(stop);
  const [chosenMode, setChosenMode] = useState<WindowMode>("window");
  const [draft, setDraft] = useState<WindowDraft | null>(null);
  const mode = modeOf(shape, chosenMode);

  const saved: WindowDraft =
    shape.kind === "window"
      ? { start: shape.start, end: shape.end }
      : { start: "", end: "" };

  const shown = draft ?? saved;

  const problem = windowProblem(shown, overnight);

  function changeWindow(next: WindowDraft) {
    if (next.start && next.end && windowProblem(next, overnight) === null) {
      setDraft(null);
      onChange(timeWindowAppointment(day, next.start, next.end));

      return;
    }

    setDraft(next);

    // A window missing an end is no window yet; the stop waits for both.
    if (shape.kind !== "none") {
      onChange({
        appointmentDay: day,
        appointmentStart: "",
        appointmentEnd: "",
      });
    }
  }

  function switchTo(next: WindowMode) {
    setChosenMode(next);
    setDraft(null);

    if (next === "fcfs") {
      onChange(firstComeAppointment(day));

      return;
    }

    if (next === "exact") {
      const start = shape.kind === "window" ? shape.start : "";

      onChange(
        start
          ? exactAppointment(day, start)
          : { appointmentDay: day, appointmentStart: "", appointmentEnd: "" }
      );

      return;
    }

    const start = shape.kind === "exact" ? shape.time : "";

    onChange(
      start
        ? timeWindowAppointment(day, start, laterTime(start, 2))
        : { appointmentDay: day, appointmentStart: "", appointmentEnd: "" }
    );
  }

  return (
    <div className="grid gap-1.5">
      <fieldset
        aria-describedby={error ? errorId : undefined}
        aria-labelledby={labelledBy}
        className="m-0 grid min-w-0 gap-2 border-0 p-0"
      >
        <div className="bg-muted grid grid-cols-3 rounded-lg p-1">
          {modes.map(({ id, label, description }) => (
            <button
              key={id}
              type="button"
              aria-label={description}
              title={description}
              aria-pressed={mode === id}
              className="text-control text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground h-8 rounded-md font-medium transition-colors aria-pressed:shadow-xs max-md:h-10"
              onClick={() => {
                if (mode !== id) {
                  switchTo(id);
                }
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === "window" ? (
          <FieldFrame invalid={invalid || problem !== null} zone={zone}>
            <input
              aria-label={`${stopName} window from`}
              className={timeInputClass}
              onChange={(event) =>
                changeWindow({ ...shown, start: event.target.value })
              }
              type="time"
              value={shown.start}
            />
            <span className="text-muted-foreground">to</span>
            <input
              aria-label={`${stopName} window to`}
              className={timeInputClass}
              onChange={(event) =>
                changeWindow({ ...shown, end: event.target.value })
              }
              type="time"
              value={shown.end}
            />
          </FieldFrame>
        ) : null}
        {mode === "exact" ? (
          <FieldFrame invalid={invalid} zone={zone}>
            <span className="text-muted-foreground">At</span>
            <input
              aria-label={`${stopName} appointment time`}
              className={timeInputClass}
              onChange={(event) => {
                if (event.target.value) {
                  onChange(exactAppointment(day, event.target.value));
                }
              }}
              type="time"
              value={shape.kind === "exact" ? shape.time : ""}
            />
          </FieldFrame>
        ) : null}
        {mode === "fcfs" ? (
          <FieldFrame invalid={false} zone="">
            <span>First come, first served</span>
          </FieldFrame>
        ) : null}
      </fieldset>
      {error || problem ? (
        <p className="text-destructive-text text-meta font-medium" id={errorId}>
          {error ?? problem}
        </p>
      ) : null}
      {note && !error && !problem ? (
        <p className="text-muted-foreground text-meta">{note}</p>
      ) : null}
    </div>
  );
}
