import type { FleetDriverKey } from "./fleet-drivers";

/**
 * Where a live truck is now. `driving` heads for stop `toStop`, `hoursOut`
 * of driving away; `resting` pulled into the rest stop on the way to
 * `toStop` `minutesAgo`; `on_site` arrived at stop `atStop` `minutesAgo`;
 * `deadhead` left the last drop of a load delivered earlier today and is
 * driving empty to this load's first pickup.
 */
export type BusyDayPhase =
  | { kind: "driving"; toStop: number; hoursOut: number }
  | { kind: "resting"; toStop: number; minutesAgo: number }
  | { kind: "on_site"; atStop: number; minutesAgo: number }
  | { kind: "deadhead"; after: string };

/**
 * How the next stop's window sits against the truck's ETA: comfortably
 * inside it, ending before it (running late), or already over by
 * `lateHours` (late).
 */
export type BusyDayTiming = "on_time" | "at_risk" | { lateHours: number };

export type LiveLoad = {
  loadNumber: string;
  driver: FleetDriverKey;
  /** Fixture facility of each stop, in order. */
  route: number[];
  /** How many leading stops are pickups; the rest are drop-offs. */
  pickups?: number;
  phase: BusyDayPhase;
  timing?: BusyDayTiming;
};

export type DeliveredLoad = {
  loadNumber: string;
  driver: FleetDriverKey;
  route: number[];
  completedHours: number;
};

export type OpenLoad = {
  loadNumber: string;
  route: number[];
  pickupHours: number;
  /** A pending offer to one of the organization's own drivers. */
  offer?: { driver: FleetDriverKey; expiresHours: number; seen: boolean };
};

/**
 * Seventeen trucks reporting now, spread along their lanes: three driving
 * empty to a pickup after delivering earlier today, three at a pickup, two
 * at the receiver, one on a break and the rest on the road. Two run close
 * to the window (CRF-10608, CRF-10609) and CRF-10602 is late for its pickup
 * by minutes, beside the older scenarios' loads late by hours. Two loads drop
 * at two stops and one picks up twice.
 */
export const LIVE_LOADS: LiveLoad[] = [
  {
    loadNumber: "CRF-10601",
    driver: "rayHolt",
    route: [8, 9],
    phase: { kind: "deadhead", after: "CRF-10613" },
  },
  {
    loadNumber: "CRF-10602",
    driver: "wadeCollins",
    route: [16, 17],
    phase: { kind: "deadhead", after: "CRF-10619" },
    timing: { lateHours: 0.4 },
  },
  {
    loadNumber: "CRF-10603",
    driver: "luisGarza",
    route: [10, 11],
    phase: { kind: "deadhead", after: "CRF-10620" },
  },
  {
    loadNumber: "CRF-10604",
    driver: "arjunMehta",
    route: [4, 5],
    phase: { kind: "on_site", atStop: 0, minutesAgo: 35 },
  },
  {
    loadNumber: "CRF-10605",
    driver: "kevinBrandt",
    route: [14, 15],
    phase: { kind: "on_site", atStop: 0, minutesAgo: 95 },
  },
  {
    loadNumber: "CRF-10606",
    driver: "keishaMoore",
    route: [6, 8, 9],
    pickups: 2,
    phase: { kind: "on_site", atStop: 1, minutesAgo: 15 },
  },
  {
    loadNumber: "CRF-10607",
    driver: "andreDubois",
    route: [12, 13, 10],
    phase: { kind: "driving", toStop: 2, hoursOut: 2.2 },
  },
  {
    loadNumber: "CRF-10608",
    driver: "bobbyFields",
    route: [0, 1],
    phase: { kind: "driving", toStop: 1, hoursOut: 1.6 },
    timing: "at_risk",
  },
  {
    loadNumber: "CRF-10609",
    driver: "colleenShaw",
    route: [18, 19],
    phase: { kind: "driving", toStop: 1, hoursOut: 2 },
    timing: "at_risk",
  },
  {
    loadNumber: "CRF-10610",
    driver: "samuelOkoro",
    route: [2, 3],
    phase: { kind: "driving", toStop: 1, hoursOut: 0.7 },
  },
  {
    // On her break at the Mattoon truck stop right now.
    loadNumber: "CRF-10611",
    driver: "meganWalsh",
    route: [14, 15],
    phase: { kind: "resting", toStop: 1, minutesAgo: 12 },
  },
  {
    loadNumber: "CRF-10612",
    driver: "linaPark",
    route: [6, 7],
    phase: { kind: "on_site", atStop: 1, minutesAgo: 20 },
  },
  {
    loadNumber: "CRF-10614",
    driver: "frankRusso",
    route: [12, 13],
    phase: { kind: "on_site", atStop: 1, minutesAgo: 50 },
  },
  {
    loadNumber: "CRF-10615",
    driver: "derekSimmons",
    route: [16, 17],
    phase: { kind: "driving", toStop: 1, hoursOut: 0.5 },
  },
  {
    loadNumber: "CRF-10616",
    driver: "tashaGreen",
    route: [0, 1],
    phase: { kind: "driving", toStop: 1, hoursOut: 4.5 },
  },
  {
    loadNumber: "CRF-10617",
    driver: "victorNguyen",
    route: [4, 5],
    phase: { kind: "driving", toStop: 1, hoursOut: 0.6 },
  },
  {
    loadNumber: "CRF-10618",
    driver: "paulBecker",
    route: [18, 19],
    phase: { kind: "driving", toStop: 1, hoursOut: 7.5 },
  },
];

/** Delivered earlier today by drivers now heading empty to their next pickup. */
export const DELIVERED_LOADS: DeliveredLoad[] = [
  {
    loadNumber: "CRF-10613",
    driver: "rayHolt",
    route: [8, 9],
    completedHours: -2,
  },
  {
    loadNumber: "CRF-10619",
    driver: "wadeCollins",
    route: [16, 17],
    completedHours: -3.5,
  },
  {
    loadNumber: "CRF-10620",
    driver: "luisGarza",
    route: [12, 13],
    completedHours: -3,
  },
];

/** Waiting for a driver: one with no offer yet picks up today. */
export const OPEN_LOADS: OpenLoad[] = [
  { loadNumber: "CRF-10621", route: [10, 11], pickupHours: 3 },
  {
    loadNumber: "CRF-10622",
    route: [4, 5],
    pickupHours: 20,
    offer: { driver: "oscarReyes", expiresHours: 6, seen: false },
  },
  {
    loadNumber: "CRF-10623",
    route: [6, 7],
    pickupHours: 5,
    offer: { driver: "hannahSato", expiresHours: 2, seen: true },
  },
];
