import type {
  SeedPersonaEmail,
  SeedRequest,
  SeedScenario,
  SeedStop,
} from "./scenarios";

type DriverEmail = SeedPersonaEmail;
type DriverView = "requests" | "active" | "history";

function requestBase(email: DriverEmail, createdHours: number) {
  return {
    email,
    createdHours,
    sentHours: createdHours,
    dispatch: {
      status: "sent" as const,
      attemptCount: 1,
      createdHours,
      lastAttemptHours: createdHours + 0.1,
    },
  };
}

function driverRequest(
  email: DriverEmail,
  state: "pending" | "accepted",
  createdHours: number
): SeedRequest {
  const base = requestBase(email, createdHours);

  return state === "accepted"
    ? { ...base, state, acceptedHours: createdHours + 1 }
    : { ...base, state };
}

/** Hours from pickup to the receiver's appointment on every seeded lane. */
const TRANSIT_HOURS = 18;

/** An hour at each dock unless the receiver held the truck longer. */
const DEFAULT_DWELL_HOURS = 1;

function routeStops(
  location: number,
  pickup: number,
  completed: boolean,
  dropoffDwellHours = DEFAULT_DWELL_HOURS
): SeedStop[] {
  const stops: SeedStop[] = [
    { type: "pickup", location, appointmentHours: pickup },
    {
      type: "dropoff",
      location: location + 1,
      appointmentHours: pickup + TRANSIT_HOURS,
    },
  ];

  if (completed) {
    for (const [index, stop] of stops.entries()) {
      const dwell = index === 0 ? DEFAULT_DWELL_HOURS : dropoffDwellHours;
      stop.arrivedHours = pickup + index * TRANSIT_HOURS;
      stop.departedHours = pickup + index * TRANSIT_HOURS + dwell;
    }
  }

  return stops;
}

/**
 * Completed primary loads whose receiver held the truck past free time, so
 * detention charges exist to review, approve, bill, adjust or waive.
 */
const HISTORY_DROPOFF_DWELL_HOURS = new Map<number, number>([
  [1, 3.5],
  [2, 4],
  [3, 3.25],
  [5, 5],
]);

function requestStops(
  index: number,
  location: number,
  pickup: number
): SeedStop[] {
  const first: SeedStop = {
    type: "pickup",
    location,
    appointmentHours: pickup,
  };

  const last: SeedStop = {
    type: "dropoff",
    location: location + 1,
    appointmentHours: pickup + 18,
  };

  if (index === 2) {
    return [
      first,
      { type: "pickup", location, appointmentHours: pickup + 2 },
      last,
    ];
  }

  if (index === 3) {
    first.instructions =
      "Check in at the east gate with your pickup number. Park in the staging lane until the shipping clerk assigns a dock. Trailer must be clean, dry, and free of odors. Bring two load bars and retain the signed bill of lading for the receiving appointment.";
  }

  if (index === 4) {
    last.minimal = true;
    last.appointment = "unscheduled";
  }

  if (index === 5) {
    first.appointment = "start-only";
  }

  if (index === 6) {
    last.appointment = "end-only";
  }

  if (index === 7) {
    first.appointment = "overnight";
  }

  return [first, last];
}

function mainDriverScenario(view: DriverView, index: number): SeedScenario {
  const history = view === "history";

  const config = {
    requests: {
      number: 10_491,
      status: "awaiting_driver",
      pickup: 24 + index * 12,
    },
    active: { number: 10_531, status: "active", pickup: 48 + index * 72 },
    history: { number: 10_301, status: "completed", pickup: -48 - index * 72 },
  } as const;

  const { number, status, pickup } = config[view];
  const created = history ? pickup - 48 : -24 - index / 2;
  const location = (index % 3) * 2;

  const dwell =
    (history ? HISTORY_DROPOFF_DWELL_HOURS.get(index) : undefined) ??
    DEFAULT_DWELL_HOURS;

  // Completed an hour after leaving the receiver.
  const completedHours = pickup + TRANSIT_HOURS + dwell + 1;

  const stops =
    view === "requests"
      ? requestStops(index, location, pickup)
      : routeStops(location, pickup, history, dwell);

  // CRF-10484 is underway; additional accepted loads are booked ahead.
  return {
    tenant: index % 4 === 0 ? "secondary" : "primary",
    loadNumber: `${index % 4 === 0 ? "BLR" : "CRF"}-${number + index + (index % 4 === 0 ? 10_000 : 0)}`,
    status,
    updatedHours: history ? completedHours : -3,
    completedHours: history ? completedHours : undefined,
    stops,
    request:
      view === "requests"
        ? {
            ...driverRequest("driver", "pending", created),
            ...offerTiming(index),
          }
        : driverRequest("driver", "accepted", created),
  };
}

/** Expiry pills: two lapse within the hour (one under 15 min); some still unseen. */
const OFFER_EXPIRY_HOURS = [0.2, 0.75, 5, 30];

function offerTiming(index: number) {
  return {
    expiresHours: OFFER_EXPIRY_HOURS[index],
    seenHours: index % 3 === 0 ? undefined : -1,
  };
}

function personaScenarios(
  email: "secondDriver" | "unverifiedDriver"
): SeedScenario[] {
  return (["awaiting_driver", "active", "completed"] as const).map(
    (status, index) => {
      const pickupByStatus = {
        awaiting_driver: 24,
        active: -4,
        completed: -48,
      };

      const pickup = pickupByStatus[status];

      return {
        tenant: "primary",
        loadNumber: `CRF-${(email === "secondDriver" ? 10_541 : 10_551) + index}`,
        status,
        completedHours: status === "completed" ? -28 : undefined,
        updatedHours: status === "completed" ? -28 : -10,
        stops: routeStops(0, pickup, status === "completed"),
        request: driverRequest(
          email,
          status === "awaiting_driver" ? "pending" : "accepted",
          -80
        ),
        rosterDriver: personaRosterDriver(email, status),
      };
    }
  );
}

/**
 * Maya runs all her loads as the organization's own driver; Lucas's open
 * offer is an own-driver load too, while his other loads stay with his carrier.
 */
function personaRosterDriver(
  email: "secondDriver" | "unverifiedDriver",
  status: SeedScenario["status"]
): SeedScenario["rosterDriver"] {
  if (email === "secondDriver") {
    return "mayaPatel";
  }

  return status === "awaiting_driver" ? "lucasMorgan" : undefined;
}

export function driverScenarios(): SeedScenario[] {
  // The original named scenarios contribute one row to each main-driver view.
  const rows = (
    [
      ["requests", 22],
      ["active", 5],
      ["history", 22],
    ] as const
  ).flatMap(([view, count]) =>
    Array.from({ length: count }, (_, index) => mainDriverScenario(view, index))
  );

  rows.push(
    ...personaScenarios("secondDriver"),
    ...personaScenarios("unverifiedDriver"),
    {
      tenant: "primary",
      loadNumber: "CRF-10472",
      status: "draft",
      stops: routeStops(0, 24, false),
      request: {
        ...requestBase("driver", -20),
        state: "declined",
        declinedHours: -19,
      },
    },
    {
      tenant: "primary",
      loadNumber: "CRF-10478",
      status: "awaiting_driver",
      stops: routeStops(2, 24, false),
      previousRequest: {
        ...requestBase("driver", -20),
        state: "revoked",
        revokedHours: -19,
      },
      request: driverRequest("secondDriver", "pending", -18),
    },
    ...cancelledAssignmentScenarios(),
    ...nearestDriverScenarios()
  );

  return rows;
}

/**
 * Drivers who accepted and then gave the load back: it returns to awaiting a
 * driver and the broker who sent the offer is emailed. Daniel's email went
 * out; Maya's failed after every attempt.
 */
function cancelledAssignmentScenarios(): SeedScenario[] {
  return (
    [
      ["CRF-10479", "driver", 20],
      ["CRF-10480", "secondDriver", 40],
    ] as const
  ).map(([loadNumber, email, pickup]) => ({
    tenant: "primary",
    loadNumber,
    status: "awaiting_driver",
    updatedHours: -6,
    stops: routeStops(2, pickup, false),
    request: {
      ...requestBase(email, -30),
      state: "cancelled",
      acceptedHours: -29,
      cancelledHours: -6,
    },
  }));
}

/**
 * An own-driver load waiting for a driver, picking up in Joliet the day
 * after tomorrow, and the recent drops that place the roster around it:
 * Emma's in Joliet yesterday and Jamal's in Phoenix.
 */
function nearestDriverScenarios(): SeedScenario[] {
  return [
    {
      tenant: "primary",
      loadNumber: "CRF-10561",
      status: "awaiting_driver",
      updatedHours: -2,
      // Back to Atlanta: both stops stay on the customer's lane.
      stops: [
        { type: "pickup", location: 1, appointmentHours: 30 },
        { type: "dropoff", location: 0, appointmentHours: 30 + TRANSIT_HOURS },
      ],
      forOwnDrivers: true,
    },
    {
      tenant: "primary",
      loadNumber: "CRF-10562",
      status: "completed",
      completedHours: -20,
      updatedHours: -20,
      stops: routeStops(0, -40, true),
      rosterDriver: "emmaBrooks",
    },
    {
      tenant: "primary",
      loadNumber: "CRF-10563",
      status: "completed",
      completedHours: -30,
      updatedHours: -30,
      stops: routeStops(4, -50, true),
      rosterDriver: "jamalReed",
    },
  ];
}
