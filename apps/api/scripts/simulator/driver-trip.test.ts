import { describe, expect, it } from "vitest";

import type { Behaviour } from "./behaviours";
import { resumeTrip, stepTrip } from "./driver-trip";
import type { SimLoad, SimStop, TripEffect } from "./driver-trip";
import { legMinutes } from "./lane-path";
import { createRandom } from "./random";

const memphis = { latitude: 35.1495, longitude: -90.049 };
const indianapolis = { latitude: 39.7684, longitude: -86.1581 };
const truckNearMemphis = { latitude: 34.9, longitude: -90.3 };

function stop(
  id: string,
  type: SimStop["type"],
  position: SimStop["position"],
  progress: Partial<SimStop> = {}
): SimStop {
  return {
    id,
    type,
    position,
    appointmentMinute: null,
    windowEndMinute: null,
    arrived: false,
    departed: false,
    label: id,
    ...progress,
  };
}

function load(overrides: Partial<SimLoad> = {}): SimLoad {
  return {
    requestId: "request-1",
    loadNumber: "CRF-1",
    stops: [
      stop("pickup", "pickup", memphis),
      stop("dropoff", "dropoff", indianapolis),
    ],
    started: false,
    ...overrides,
  };
}

type Played = { minute: number; effect: TripEffect };

/** Plays a trip minute by minute until it is done. */
function play(
  simLoad: SimLoad,
  behaviour: Behaviour,
  { seed = 7, lastPosition = truckNearMemphis } = {}
): Played[] {
  const random = createRandom(seed);
  let trip = resumeTrip(simLoad, behaviour, lastPosition, 0, random);
  const played: Played[] = [];

  for (let minute = 1; trip.phase.kind !== "done"; minute += 1) {
    if (minute > 5000) {
      throw new Error("The trip never finished");
    }

    const step = stepTrip(trip, minute, random);
    ({ trip } = step);
    played.push(...step.effects.map((effect) => ({ minute, effect })));
  }

  return played;
}

/** The phone's actions without the position fixes and log notes. */
function actions(played: Played[]) {
  return played
    .filter(
      ({ effect }) => effect.kind !== "position" && effect.kind !== "note"
    )
    .map(({ effect }) =>
      "stop" in effect ? `${effect.kind} ${effect.stop.id}` : effect.kind
    );
}

function minuteOf(played: Played[], action: string) {
  const found = played.find(
    ({ effect }) =>
      ("stop" in effect ? `${effect.kind} ${effect.stop.id}` : effect.kind) ===
      action
  );

  if (!found) {
    throw new Error(`No ${action} was played`);
  }

  return found.minute;
}

describe("driver trip", () => {
  it("plays a load from setting off to completion in order", () => {
    expect(actions(play(load(), "normal"))).toStrictEqual([
      "start_tracking",
      "arrive pickup",
      "depart pickup",
      "arrive dropoff",
      "depart dropoff",
      "proof dropoff",
      "complete",
    ]);
  });

  it("dwells 30 to 90 minutes at each stop", () => {
    const played = play(load(), "normal");

    for (const id of ["pickup", "dropoff"]) {
      const dwell =
        minuteOf(played, `depart ${id}`) - minuteOf(played, `arrive ${id}`);

      expect(dwell).toBeGreaterThanOrEqual(30);
      expect(dwell).toBeLessThanOrEqual(90);
    }
  });

  it("reports a position every minute while sharing location", () => {
    const played = play(load(), "normal");
    const start = minuteOf(played, "start_tracking");
    const end = minuteOf(played, "depart dropoff");

    const fixMinutes = new Set(
      played
        .filter(({ effect }) => effect.kind === "position")
        .map(({ minute }) => minute)
    );

    for (let minute = start; minute <= end; minute += 1) {
      expect(fixMinutes.has(minute)).toBeTruthy();
    }
  });

  it("drives the loaded leg in about the time the distance takes", () => {
    const played = play(load(), "normal");

    const driven =
      minuteOf(played, "arrive dropoff") - minuteOf(played, "depart pickup");

    const planned = legMinutes(memphis, indianapolis, 55);

    expect(driven).toBeGreaterThan(planned * 0.9);
    expect(driven).toBeLessThan(planned * 1.15);
  });

  it("drives slower than the plan when slow, so the same leg takes longer", () => {
    const legTime = (behaviour: Behaviour) => {
      const played = play(load(), behaviour);

      return (
        minuteOf(played, "arrive dropoff") - minuteOf(played, "depart pickup")
      );
    };

    expect(legTime("slow")).toBeGreaterThan(legTime("normal") * 1.3);
  });

  it("taps arrival 20 to 60 minutes after reaching the stop when forgetful", () => {
    const played = play(load(), "forgetful");

    const reached = played.find(
      ({ effect }) =>
        effect.kind === "note" && effect.text.startsWith("reaches pickup")
    );

    const delay = minuteOf(played, "arrive pickup") - (reached?.minute ?? 0);

    expect(delay).toBeGreaterThanOrEqual(20);
    expect(delay).toBeLessThanOrEqual(60);
  });

  it("holds fixes on the phone for 30 to 60 minutes once when quiet", () => {
    const played = play(load(), "quiet");

    const held = played.filter(
      ({ effect }) => effect.kind === "position" && !effect.deliver
    );

    const first = held[0]?.minute ?? 0;
    const last = held.at(-1)?.minute ?? 0;

    expect(held.length).toBeGreaterThanOrEqual(30);
    expect(held.length).toBeLessThanOrEqual(60);
    // One unbroken gap, then the phone delivers again.
    expect(last - first + 1).toBe(held.length);

    expect(
      played.some(
        ({ minute, effect }) =>
          minute === last + 1 && effect.kind === "position" && effect.deliver
      )
    ).toBeTruthy();
  });

  it("messages dispatch once on the loaded leg when chatty", () => {
    const played = play(load(), "chatty");
    const messages = played.filter(({ effect }) => effect.kind === "message");

    expect(messages).toHaveLength(1);

    expect(messages[0]?.minute).toBeGreaterThan(
      minuteOf(played, "depart pickup")
    );

    expect(messages[0]?.minute).toBeLessThan(
      minuteOf(played, "arrive dropoff")
    );
  });

  it("plays the same trip for the same seed", () => {
    expect(play(load(), "quiet", { seed: 3 })).toStrictEqual(
      play(load(), "quiet", { seed: 3 })
    );
  });

  it("sets off in time for a later pickup appointment instead of at once", () => {
    const appointment = 600;

    const played = play(
      load({
        stops: [
          stop("pickup", "pickup", memphis, {
            appointmentMinute: appointment,
            windowEndMinute: appointment + 120,
          }),
          stop("dropoff", "dropoff", indianapolis),
        ],
      }),
      "normal"
    );

    const setOff = minuteOf(played, "start_tracking");
    const arrived = minuteOf(played, "arrive pickup");

    expect(setOff).toBeGreaterThan(400);
    expect(arrived).toBeLessThanOrEqual(appointment + 120);
  });

  it("resumes a dwell at a stop arrived at but not left", () => {
    const resumed = load({
      started: true,
      stops: [
        stop("pickup", "pickup", memphis, { arrived: true, departed: true }),
        stop("dropoff", "dropoff", indianapolis, { arrived: true }),
      ],
    });

    expect(actions(play(resumed, "normal"))).toStrictEqual([
      "depart dropoff",
      "proof dropoff",
      "complete",
    ]);
  });

  it("resumes the drive to the next stop without tracking again", () => {
    const resumed = load({
      started: true,
      stops: [
        stop("pickup", "pickup", memphis, { arrived: true, departed: true }),
        stop("dropoff", "dropoff", indianapolis),
      ],
    });

    expect(actions(play(resumed, "normal"))).toStrictEqual([
      "arrive dropoff",
      "depart dropoff",
      "proof dropoff",
      "complete",
    ]);
  });

  it("completes at once when every stop was already left", () => {
    const resumed = load({
      started: true,
      stops: [
        stop("pickup", "pickup", memphis, { arrived: true, departed: true }),
        stop("dropoff", "dropoff", indianapolis, {
          arrived: true,
          departed: true,
        }),
      ],
    });

    expect(actions(play(resumed, "normal"))).toStrictEqual([
      "proof dropoff",
      "complete",
    ]);
  });
});
