import type { PgInsertValue } from "drizzle-orm/pg-core";

import { offsetByHours } from "@/common/utils/date";
import type { deliveryStops } from "@/core/database/schemas";
import type { SeedScenario, SeedStop } from "@/core/database/seed/scenarios";
import { GeocodeStatus } from "@/core/geocoding/geocodable-address";
import { arrivalAreaValues } from "@/geofences/arrival-area.sql";

import {
  DROPOFF_INSTRUCTIONS,
  facilityArrivalArea,
  facilityAt,
  PICKUP_INSTRUCTIONS,
} from "../facilities";
import type { SeedFacility } from "../facilities";

/** A stop insert; arrival outlines are SQL expressions. */
type StopRow = PgInsertValue<typeof deliveryStops>;

function appointmentColumns(
  stop: SeedStop,
  position: number,
  scenario: SeedScenario,
  now: Date
) {
  const fallback =
    scenario.status === "completed" ? -48 + position * 18 : 24 + position * 18;

  const start = offsetByHours(now, stop.appointmentHours ?? fallback);

  if (stop.appointment === "overnight") {
    // 03:00 UTC is the previous local evening on all seeded US lanes.
    start.setUTCHours(3, 0, 0, 0);
  }

  const end = offsetByHours(start, stop.appointment === "overnight" ? 6 : 2);
  const unscheduled = stop.appointment === "unscheduled";

  return {
    appointmentStart:
      unscheduled || stop.appointment === "end-only" ? null : start,
    appointmentEnd:
      unscheduled || stop.appointment === "start-only" ? null : end,
  };
}

function facilityColumns(location: SeedFacility, minimal: boolean | undefined) {
  if (!minimal) {
    return { ...location, geocodeStatus: GeocodeStatus.Resolved };
  }

  // Minimal stops lack a street, so the geocoder could not place them.
  return {
    ...location,
    locationName: null,
    street: null,
    postalCode: null,
    latitude: null,
    longitude: null,
    geocodeStatus: GeocodeStatus.Unresolved,
  };
}

/** The index of the fixture facility a seeded stop is placed at. */
export function stopFacilityIndex(stop: SeedStop, position: number) {
  return stop.location ?? position % 2;
}

/** Where the load starts: its first stop's facility, or the first lane's for a load without stops. */
export function originFacilityIndex(scenario: SeedScenario) {
  const [first] = scenario.stops;

  return first ? stopFacilityIndex(first, 0) : 0;
}

/** The fixture facility a seeded stop is placed at. */
export function stopFacility(stop: SeedStop, position: number) {
  return facilityAt(stopFacilityIndex(stop, position));
}

function stopRow(
  deliveryId: string,
  customerLocationId: string | null,
  now: Date,
  position: number,
  stop: SeedStop,
  scenario: SeedScenario
): StopRow {
  const location = stopFacility(stop, position);

  const appointment = appointmentColumns(stop, position, scenario, now);

  const instructions =
    stop.type === "pickup" ? PICKUP_INSTRUCTIONS : DROPOFF_INSTRUCTIONS;

  return {
    ...facilityColumns(location, stop.minimal),
    // Planned from the saved facility, the stop copies its arrival area.
    ...arrivalAreaValues(
      stop.minimal
        ? null
        : facilityArrivalArea(stopFacilityIndex(stop, position))
    ),
    ...appointment,
    arrivedAt:
      stop.arrivedHours === undefined
        ? undefined
        : offsetByHours(now, stop.arrivedHours),
    departedAt:
      stop.departedHours === undefined
        ? undefined
        : offsetByHours(now, stop.departedHours),
    // Seeded milestones are entered by the broker (see builders/milestones).
    arrivalSource: stop.arrivedHours === undefined ? undefined : "broker",
    departureSource: stop.departedHours === undefined ? undefined : "broker",
    createdAt: offsetByHours(
      now,
      Math.min(-96, (scenario.request?.createdHours ?? -48) - 1)
    ),
    deliveryId,
    customerLocationId,
    instructions: stop.minimal ? null : (stop.instructions ?? instructions),
    position,
    type: stop.type,
    updatedAt: offsetByHours(
      now,
      stop.updatedHours ??
        stop.departedHours ??
        stop.arrivedHours ??
        Math.min(-96, (scenario.request?.createdHours ?? -48) - 1)
    ),
  };
}

/**
 * Stops planned from the customer's saved facility link to it, as picking a
 * location does; minimal stops were typed in by hand and link to none.
 */
export function buildStopRows(
  scenarios: SeedScenario[],
  deliveryIdFor: (scenario: SeedScenario) => string,
  locationIdFor: (scenario: SeedScenario, facilityIndex: number) => string,
  now: Date
): StopRow[] {
  return scenarios.flatMap((scenario) =>
    scenario.stops.map((stop, position) =>
      stopRow(
        deliveryIdFor(scenario),
        stop.minimal
          ? null
          : locationIdFor(scenario, stopFacilityIndex(stop, position)),
        now,
        position,
        stop,
        scenario
      )
    )
  );
}
