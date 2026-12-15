import { advanceReplayTime } from "./replay-timeline";
import type { ReplayTimeline } from "./replay-timeline";

/** Replay-time seconds per wall-clock second. */
export const REPLAY_SPEEDS = [10, 60, 300] as const;

/** Longest wall-clock step one frame may advance playback by. */
const MAX_FRAME_ELAPSED_MS = 100;

export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

export type ReplayClockState = {
  timeMs: number;
  isPlaying: boolean;
  speed: ReplaySpeed;
};

export type ReplayClock = {
  getState: () => ReplayClockState;
  subscribe: (listener: () => void) => () => void;
  /** Swaps in refreshed history, keeping the current moment where possible. */
  setTimeline: (timeline: ReplayTimeline | null) => void;
  play: () => void;
  pause: () => void;
  seek: (timeMs: number) => void;
  setSpeed: (speed: ReplaySpeed) => void;
};

/**
 * Playback state outside React. While playing, one `requestAnimationFrame`
 * loop advances the time and notifies subscribers each frame: the scrubber
 * re-renders itself, and the map moves its marker imperatively, so a frame
 * never re-renders the map component. Browser-only (replay renders client
 * side), and created per component, never shared between users.
 */
export function createReplayClock(): ReplayClock {
  let timeline: ReplayTimeline | null = null;
  let state: ReplayClockState = { timeMs: 0, isPlaying: false, speed: 60 };
  let frame: number | null = null;
  let previousFrameAt: number | null = null;
  const listeners = new Set<() => void>();

  const update = (next: Partial<ReplayClockState>) => {
    state = { ...state, ...next };

    for (const listener of listeners) {
      listener();
    }
  };

  const stopLoop = () => {
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  };

  const tick = (now: number) => {
    if (!timeline) {
      return;
    }

    // Capped: frames pause in a hidden tab, and the first frame back must
    // not carry the whole absence (minutes at 300x would skip hours).
    const elapsedMs =
      previousFrameAt === null
        ? 0
        : Math.min(now - previousFrameAt, MAX_FRAME_ELAPSED_MS);

    previousFrameAt = now;

    const timeMs = advanceReplayTime(
      timeline,
      state.timeMs,
      elapsedMs,
      state.speed
    );

    const finished = timeMs >= timeline.endMs;

    frame = finished ? null : requestAnimationFrame(tick);
    update({ timeMs, isPlaying: !finished });
  };

  const clamp = (timeMs: number) =>
    timeline
      ? Math.min(Math.max(timeMs, timeline.startMs), timeline.endMs)
      : timeMs;

  return {
    getState: () => state,

    subscribe: (listener) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },

    setTimeline: (next) => {
      const isFirst = timeline === null;
      timeline = next;

      if (!next) {
        stopLoop();
        update({ isPlaying: false });
      } else if (isFirst) {
        update({ timeMs: next.startMs });
      } else {
        update({ timeMs: clamp(state.timeMs) });
      }
    },

    play: () => {
      if (!timeline || state.isPlaying || timeline.startMs === timeline.endMs) {
        return;
      }

      previousFrameAt = null;
      frame = requestAnimationFrame(tick);

      // Playing from the end starts over.
      update({
        isPlaying: true,
        timeMs:
          state.timeMs >= timeline.endMs ? timeline.startMs : state.timeMs,
      });
    },

    pause: () => {
      stopLoop();

      if (state.isPlaying) {
        update({ isPlaying: false });
      }
    },

    seek: (timeMs) => update({ timeMs: clamp(timeMs) }),

    setSpeed: (speed) => update({ speed }),
  };
}
