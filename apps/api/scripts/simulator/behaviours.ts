import type { Random } from "./random";

export const BEHAVIOURS = [
  "normal",
  "slow",
  "quiet",
  "forgetful",
  "decliner",
  "chatty",
] as const;

/** How a simulated driver behaves; see the README beside this file. */
export type Behaviour = (typeof BEHAVIOURS)[number];

export type Scenario = Behaviour | "mixed";

/** Relative weights of each behaviour when they are mixed. */
const MIXED_WEIGHTS: Record<Behaviour, number> = {
  normal: 4,
  slow: 1.5,
  quiet: 1.5,
  forgetful: 1,
  decliner: 1,
  chatty: 1,
};

/** Average speeds, in miles per hour. Trucks plan their day at the normal one. */
export const PLANNED_MPH = 55;

const SLOW_MPH = 38;

export function cruiseMph(behaviour: Behaviour) {
  return behaviour === "slow" ? SLOW_MPH : PLANNED_MPH;
}

export function behaviourFor(scenario: Scenario, random: Random): Behaviour {
  if (scenario !== "mixed") {
    return scenario;
  }

  const total = BEHAVIOURS.reduce((sum, name) => sum + MIXED_WEIGHTS[name], 0);
  let draw = random.between(0, total);

  for (const name of BEHAVIOURS) {
    draw -= MIXED_WEIGHTS[name];

    if (draw < 0) {
      return name;
    }
  }

  return "normal";
}

export const CHATTY_MESSAGES = [
  "Running smooth so far, should make the window.",
  "Traffic is building near the next exit, will update if it slows me down.",
  "Fuel stop done, back on the road.",
  "Is the receiver open late if I get there after the window?",
  "Weather is getting rough out here, taking it slow.",
] as const;
