import { Pause, Play, X } from "lucide-react";
import type { CSSProperties } from "react";

import { MapPanelButton } from "@/components/app/map-panel";
import { formatShortDateTimeInZone } from "@/lib/date-formatting";

import { REPLAY_SPEEDS } from "./replay-clock";
import type { ReplayClock, ReplaySpeed } from "./replay-clock";
import { formatReplayTime } from "./replay-format";
import type { ReplayTimeline } from "./replay-timeline";
import { useReplayState } from "./use-replay-clock";

const SCRUB_STEP_MS = 1000;

const speedLabels: Record<ReplaySpeed, string> = {
  10: "Slow",
  60: "Normal",
  300: "Fast",
};

/** A moment worth finding on the line, such as a stop's arrival. */
export type ReplayMark = { timeMs: number; label: string };

type ReplayScrubberProps = {
  clock: ReplayClock;
  timeline: ReplayTimeline;
  timeZone: string;
  /** Ticks on the line; those outside the recorded time are left out. */
  marks: ReplayMark[];
  onClose: () => void;
};

/**
 * The replay's controls in the map's footer: play, the line of recorded
 * time with a tick at each arrival, the moment shown, how fast it plays, and
 * the way out. Subscribes to the clock itself, so only this small component
 * re-renders on each animation frame.
 */
export function ReplayScrubber({
  clock,
  timeline,
  timeZone,
  marks,
  onClose,
}: ReplayScrubberProps) {
  const { timeMs, isPlaying, speed } = useReplayState(clock);
  const span = timeline.endMs - timeline.startMs;
  const canPlay = span > 0;

  const nextSpeed =
    REPLAY_SPEEDS[(REPLAY_SPEEDS.indexOf(speed) + 1) % REPLAY_SPEEDS.length] ??
    speed;

  return (
    <fieldset className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
      <legend className="sr-only">Route replay</legend>
      <MapPanelButton
        aria-label={isPlaying ? "Pause replay" : "Play replay"}
        disabled={!canPlay}
        onClick={isPlaying ? clock.pause : clock.play}
      >
        {isPlaying ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
      </MapPanelButton>

      <div className="relative flex min-w-32 flex-1 items-center">
        <input
          aria-label="Replay time"
          aria-valuetext={formatReplayTime(timeMs, timeZone)}
          className="h-2 w-full cursor-pointer accent-white"
          disabled={!canPlay}
          max={timeline.endMs}
          min={timeline.startMs}
          onChange={(event) => clock.seek(event.currentTarget.valueAsNumber)}
          step={SCRUB_STEP_MS}
          type="range"
          value={timeMs}
        />
        {canPlay
          ? marks
              .filter(
                (mark) =>
                  mark.timeMs >= timeline.startMs &&
                  mark.timeMs <= timeline.endMs
              )
              .map((mark) => (
                <span
                  className="bg-map-foreground pointer-events-none absolute -top-1 left-(--at) h-1.5 w-0.5 -translate-x-1/2 rounded-full"
                  key={mark.timeMs}
                  style={
                    // SAFETY: React types style keys as CSS properties; a custom property is valid CSS.
                    {
                      "--at": `${((mark.timeMs - timeline.startMs) / span) * 100}%`,
                    } as CSSProperties
                  }
                  title={mark.label}
                />
              ))
          : null}
      </div>

      {/* Not a live region: it changes every frame while playing. */}
      <span className="text-map-foreground tabular-nums">
        {formatShortDateTimeInZone(new Date(timeMs), timeZone)}
      </span>

      <button
        aria-label={`Replay speed: ${speedLabels[speed]}. Change to ${speedLabels[nextSpeed]}`}
        className="text-map-foreground rounded-md border border-white/12 bg-white/8 px-2 py-0.75 font-medium outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
        onClick={() => clock.setSpeed(nextSpeed)}
        type="button"
      >
        {speedLabels[speed]}
      </button>

      <MapPanelButton aria-label="Close replay" onClick={onClose}>
        <X aria-hidden="true" />
      </MapPanelButton>
    </fieldset>
  );
}
