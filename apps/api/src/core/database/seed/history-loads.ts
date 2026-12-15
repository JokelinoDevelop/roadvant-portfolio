import { offsetByHours } from "@/common/utils/date";
import { RECENT_DROP_MAX_AGE_DAYS } from "@/roster-drivers/roster-driver-origin.sql";

import { DELIVERED_LOADS, LIVE_LOADS, OPEN_LOADS } from "./busy-day-loads";
import {
  acceptedRequest,
  legBetween,
  legDuration,
  onQuarterHour,
  ownDriver,
} from "./busy-day-scenarios";
import { laneOf } from "./facilities";
import { fleetDriverEntries } from "./fleet-drivers";
import type { FleetDriverKey } from "./fleet-drivers";
import type { SeedScenario } from "./scenarios";

/*
 * Ninety days of completed loads behind the primary organization's analytics
 * and the fleet drivers' records. Every time is in hours from `now`; the
 * outcomes come from a fixed-seed generator, so a given seed moment always
 * produces the same history.
 */

const HISTORY_DAYS = 90;
const LANE_COUNT = 10;
/** History load numbers start here, numbered in pickup order. */
const FIRST_LOAD_NUMBER = 11_001;
/** The generator's fixed seed: changing it reshuffles every outcome. */
const OUTCOME_SEED = 20_261_126;

/** Days between one load's completion and the driver's next pickup. */
const MIN_GAP_DAYS = 4;
const MAX_GAP_DAYS = 8;
/** History ends this long before the seed, clear of the busy day's loads. */
const BUSY_DAY_CLEARANCE_HOURS = 36;

const WINDOW_HOURS = 2;
const DOCK_HOURS = 1;

/** How often a stop goes wrong; outcomes cascade, so drop-offs run later. */
const LATE_PICKUP_RATE = 0.05;
/** Every driver picked up late once, on a run that differs between drivers. */
const LATE_RUN_SPREAD = 11;
/** Of the late pickups, how many get the receiver's window moved to fit. */
const REBOOKED_DROPOFF_RATE = 0.5;
const ROAD_DELAY_RATE = 0.03;
const LONG_PICKUP_WAIT_RATE = 0.04;
const LONG_DROPOFF_WAIT_RATE = 0.09;

const MINSTD_MODULUS = 2_147_483_647;
const MINSTD_MULTIPLIER = 48_271;

/**
 * The Park–Miller "minimal standard" generator: the same fractions in [0, 1)
 * on every run for one seed, in exact integer arithmetic.
 */
function minimalStandardRandom(seed: number) {
  let state = seed % MINSTD_MODULUS;

  return () => {
    state = (state * MINSTD_MULTIPLIER) % MINSTD_MODULUS;

    return (state - 1) / (MINSTD_MODULUS - 1);
  };
}

type Random = () => number;

function between(random: Random, low: number, high: number) {
  return low + random() * (high - low);
}

/** Hours from `now` to the whole minute nearest `hours` from now, as a phone taps. */
function onMinute(now: Date, hours: number) {
  const at = offsetByHours(now, hours).getTime();

  return (Math.round(at / 60_000) * 60_000 - now.getTime()) / 3_600_000;
}

/** The lane a driver's busy-day load runs, so their history centres on it. */
function homeLane(driver: FleetDriverKey) {
  const load = [...LIVE_LOADS, ...DELIVERED_LOADS].find(
    (candidate) => candidate.driver === driver
  );

  const offered = OPEN_LOADS.find((open) => open.offer?.driver === driver);
  const origin = load?.route[0] ?? offered?.route[0] ?? 0;

  return laneOf(origin);
}

/**
 * When a driver's history ends. One on a load today finished the last one
 * before it; one with only a pending offer finished long enough ago that the
 * nearest-driver ranking does not place them at that drop.
 */
function lastCompletionHours(driver: FleetDriverKey) {
  const busyToday = [...LIVE_LOADS, ...DELIVERED_LOADS].some(
    (load) => load.driver === driver
  );

  return busyToday
    ? -BUSY_DAY_CLEARANCE_HOURS
    : -(RECENT_DROP_MAX_AGE_DAYS + 1) * 24;
}

type HistoryLoad = Omit<SeedScenario, "loadNumber"> & { pickupHours: number };

/**
 * One completed run on `lane` booked at `pickupHours`. The receiver's window
 * opens when an on-time truck is due; a late pickup, a long wait at the
 * shipper or a delay on the road carry over to the drop-off.
 */
function historyLoad(
  random: Random,
  now: Date,
  driver: FleetDriverKey,
  run: { lane: number; pickupHours: number; pickupLate: boolean }
): HistoryLoad {
  const { lane, pickupHours, pickupLate } = run;
  const origin = lane * 2;
  const destination = origin + 1;
  const drive = legDuration(legBetween(origin, destination));
  const pickupStart = onQuarterHour(now, pickupHours);

  const pickupArrived = pickupLate
    ? pickupStart + WINDOW_HOURS + between(random, 0.25, 3)
    : pickupStart + between(random, -0.75, 1.25);

  // Half the time dispatch rebooks the receiver once the pickup runs late.
  const rebooked = pickupLate && random() < REBOOKED_DROPOFF_RATE;
  const dueAtShipper = rebooked ? pickupArrived : pickupStart;
  const dropoffStart = onQuarterHour(now, dueAtShipper + DOCK_HOURS + drive);

  const pickupDwell =
    random() < LONG_PICKUP_WAIT_RATE
      ? between(random, 2.5, 4.5)
      : between(random, 0.5, 1.5);

  const roadDelay =
    random() < ROAD_DELAY_RATE
      ? between(random, 2, 5)
      : between(random, -0.75, 0.25);

  const dropoffDwell =
    random() < LONG_DROPOFF_WAIT_RATE
      ? between(random, 2.75, 5.5)
      : between(random, 0.5, 1.75);

  const pickupDeparted = pickupArrived + pickupDwell;
  const dropoffArrived = pickupDeparted + drive + roadDelay;
  const dropoffDeparted = dropoffArrived + dropoffDwell;

  const completedHours = onMinute(
    now,
    dropoffDeparted + between(random, 0.25, 1)
  );

  return {
    tenant: "primary",
    status: "completed",
    pickupHours: pickupStart,
    completedHours,
    updatedHours: completedHours,
    stops: [
      {
        type: "pickup",
        location: origin,
        appointmentHours: pickupStart,
        arrivedHours: onMinute(now, pickupArrived),
        departedHours: onMinute(now, pickupDeparted),
      },
      {
        type: "dropoff",
        location: destination,
        appointmentHours: dropoffStart,
        arrivedHours: onMinute(now, dropoffArrived),
        departedHours: onMinute(now, dropoffDeparted),
      },
    ],
    // Offered a day or so before pickup.
    request: acceptedRequest(driver, pickupStart - between(random, 18, 40)),
    rosterDriver: ownDriver(driver),
  };
}

/**
 * A driver's runs over the history window: mostly their busy-day lane, every
 * other run on two more lanes, so every lane and customer has traffic. Each
 * driver picked up late at least once, so every record has a late stop.
 */
function driverHistory(
  random: Random,
  now: Date,
  driver: FleetDriverKey,
  driverIndex: number
): HistoryLoad[] {
  const home = homeLane(driver);
  const lanes = [home, (home + 3) % LANE_COUNT, home, (home + 7) % LANE_COUNT];
  const lastCompletion = lastCompletionHours(driver);
  // Example: the second driver (index 1) picked up late on their sixth run.
  const guaranteedLateRun = (driverIndex * 5) % LATE_RUN_SPREAD;
  const loads: HistoryLoad[] = [];

  let pickupHours = -HISTORY_DAYS * 24 + between(random, 0, MAX_GAP_DAYS * 24);

  for (let run = driverIndex; ; run += 1) {
    const load = historyLoad(random, now, driver, {
      lane: lanes[run % lanes.length] ?? home,
      pickupHours,
      pickupLate:
        loads.length === guaranteedLateRun || random() < LATE_PICKUP_RATE,
    });

    if ((load.completedHours ?? 0) > lastCompletion) {
      return loads;
    }

    loads.push(load);

    pickupHours =
      (load.completedHours ?? 0) +
      between(random, MIN_GAP_DAYS * 24, MAX_GAP_DAYS * 24);
  }
}

/**
 * Completed loads for every fleet driver over the last ninety days, numbered
 * from CRF-11001 in pickup order.
 */
export function historyScenarios(now: Date): SeedScenario[] {
  const random = minimalStandardRandom(OUTCOME_SEED);

  return fleetDriverEntries()
    .flatMap(([driver], driverIndex) =>
      driverHistory(random, now, driver, driverIndex)
    )
    .toSorted((left, right) => left.pickupHours - right.pickupHours)
    .map(({ pickupHours: _pickupHours, ...load }, index) => ({
      ...load,
      loadNumber: `CRF-${FIRST_LOAD_NUMBER + index}`,
    }));
}
