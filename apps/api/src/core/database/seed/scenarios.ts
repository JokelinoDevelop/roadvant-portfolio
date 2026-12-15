import { busyDayScenarios } from "./busy-day-scenarios";
import { driverScenarios } from "./driver-scenarios";
import type { FleetDriverKey } from "./fleet-drivers";
import { historyScenarios } from "./history-loads";
import type { SeedRosterDriverKey } from "./roster-drivers";

export type SeedStop = {
  type: "pickup" | "dropoff";
  appointmentHours?: number;
  appointment?:
    | "window"
    | "start-only"
    | "end-only"
    | "unscheduled"
    | "overnight";
  location?: number;
  minimal?: boolean;
  instructions?: string;
  arrivedHours?: number;
  departedHours?: number;
  updatedHours?: number;
};

/** A seeded persona, or the external recipient with no login (`other`). */
export type SeedPersonaEmail =
  | "driver"
  | "secondDriver"
  | "unverifiedDriver"
  | "other";

/** Who a request went to: a persona, or one of the busy day's fleet drivers. */
export type SeedRecipient =
  | { email: SeedPersonaEmail; fleetDriver?: never }
  | { email: "fleet"; fleetDriver: FleetDriverKey };

type SeedRequestBase = SeedRecipient & {
  createdHours: number;
  sentHours: number;
  /** Hours from now until a pending offer lapses; omitted never expires. */
  expiresHours?: number;
  /** When the driver opened the request; omitted leaves it unseen. */
  seenHours?: number;
  dispatch: {
    status: "failed" | "sent";
    attemptCount: number;
    createdHours: number;
    lastAttemptHours: number;
  };
};

export type SeedRequest = SeedRequestBase &
  (
    | {
        state: "declined";
        declinedHours: number;
        acceptedHours?: never;
        revokedHours?: never;
      }
    | { state: "pending"; acceptedHours?: never; revokedHours?: never }
    | { state: "accepted"; acceptedHours: number; revokedHours?: never }
    | { state: "revoked"; acceptedHours?: never; revokedHours: number }
    | {
        /** The driver accepted, then gave the load back. */
        state: "cancelled";
        acceptedHours: number;
        cancelledHours: number;
        revokedHours?: never;
      }
  );

export type SeedScenario = {
  tenant: "primary" | "secondary";
  loadNumber: string;
  status: "draft" | "awaiting_driver" | "active" | "completed" | "cancelled";
  updatedHours?: number;
  completedHours?: number;
  cancelledHours?: number;
  stops: SeedStop[];
  request?: SeedRequest;
  previousRequest?: SeedRequest;
  /** The organization's own driver who runs the load; such a load has no carrier. */
  rosterDriver?: SeedRosterDriverKey;
  /** An own-driver load not given to a driver yet: no carrier either. */
  forOwnDrivers?: true;
};

const readyStops: SeedStop[] = [{ type: "pickup" }, { type: "dropoff" }];
const PAGINATION_ROWS_PER_TENANT = 12;

/**
 * Each named load keeps its delivery, stop, request, and mail state together.
 * The busy day is laid out around `now` to the quarter hour, and the fleet
 * drivers' ninety days of completed loads lead up to it.
 */
export function deliveryScenarios(now: Date): SeedScenario[] {
  const named: SeedScenario[] = [
    {
      tenant: "primary",
      loadNumber: "CRF-10481",
      status: "draft",
      stops: [],
    },
    {
      tenant: "primary",
      loadNumber: "CRF-10482",
      status: "awaiting_driver",
      updatedHours: -35,
      stops: readyStops,
      request: {
        email: "driver",
        state: "pending",
        createdHours: -36,
        sentHours: -35,
        dispatch: {
          status: "failed",
          attemptCount: 2,
          createdHours: -35,
          lastAttemptHours: -34,
        },
      },
    },
    {
      tenant: "primary",
      loadNumber: "CRF-10483",
      status: "awaiting_driver",
      updatedHours: -33,
      stops: readyStops,
      request: {
        email: "other",
        state: "pending",
        createdHours: -34,
        sentHours: -33,
        dispatch: {
          status: "sent",
          attemptCount: 1,
          createdHours: -33,
          lastAttemptHours: -32,
        },
      },
    },
    {
      tenant: "primary",
      loadNumber: "CRF-10484",
      status: "active",
      updatedHours: -31,
      stops: [
        {
          type: "pickup",
          appointmentHours: -5,
          location: 0,
          arrivedHours: -4,
          departedHours: -3,
          updatedHours: -3,
        },
        { type: "dropoff", appointmentHours: 13, location: 1 },
      ],
      request: {
        email: "driver",
        state: "accepted",
        createdHours: -32,
        sentHours: -32,
        acceptedHours: -31,
        dispatch: {
          status: "sent",
          attemptCount: 1,
          createdHours: -32,
          lastAttemptHours: -31,
        },
      },
    },
    {
      tenant: "primary",
      loadNumber: "CRF-10485",
      status: "completed",
      // Finished before Daniel set off on CRF-10484, so his trips never overlap.
      updatedHours: -4.5,
      completedHours: -4.5,
      stops: [
        {
          type: "pickup",
          appointmentHours: -28.5,
          location: 0,
          arrivedHours: -27.5,
          departedHours: -26.5,
          updatedHours: -4.5,
        },
        {
          type: "dropoff",
          appointmentHours: -10.5,
          arrivedHours: -9.5,
          // A 3 h 45 m wait at the receiver bills detention.
          departedHours: -5.75,
          updatedHours: -4.5,
        },
      ],
      request: {
        email: "driver",
        state: "accepted",
        createdHours: -72,
        sentHours: -72,
        acceptedHours: -71,
        dispatch: {
          status: "sent",
          attemptCount: 1,
          createdHours: -72,
          lastAttemptHours: -72,
        },
      },
    },
    {
      tenant: "primary",
      loadNumber: "CRF-10486",
      status: "cancelled",
      updatedHours: -1,
      cancelledHours: -1,
      stops: [
        { type: "pickup", updatedHours: -1 },
        { type: "dropoff", updatedHours: -1 },
      ],
      request: {
        email: "driver",
        state: "revoked",
        createdHours: -30,
        sentHours: -30,
        revokedHours: -29,
        dispatch: {
          status: "sent",
          attemptCount: 1,
          createdHours: -30,
          lastAttemptHours: -30,
        },
      },
    },
    {
      tenant: "secondary",
      loadNumber: "CRF-10481",
      status: "draft",
      stops: readyStops,
    },
  ];

  for (let index = 1; index <= PAGINATION_ROWS_PER_TENANT; index += 1) {
    named.push(
      {
        tenant: "primary",
        loadNumber: `CRF-${10_580 + index}`,
        status: "draft",
        stops: readyStops,
      },
      {
        tenant: "secondary",
        loadNumber: `BLR-${20_880 + index}`,
        status: "draft",
        stops: readyStops,
      }
    );
  }

  return [
    ...named,
    ...driverScenarios(),
    ...busyDayScenarios(now),
    ...historyScenarios(now),
  ];
}
