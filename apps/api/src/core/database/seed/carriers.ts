import type { DatabaseService } from "@/core/database/database.provider";
import { carrierDrivers, carriers } from "@/core/database/schemas";
import type { CarrierInsert } from "@/core/database/schemas";

import type { SeedActors } from "./actors";
import { FLEET_DRIVERS, fleetDriverEntries } from "./fleet-drivers";
import type { SeedRecipient, SeedScenario } from "./scenarios";

type CarrierSeedTx = Pick<DatabaseService, "insert">;

type Tenant = SeedScenario["tenant"];

type CarrierProfile = Omit<
  CarrierInsert,
  "organizationId" | "createdBy" | "id"
> & {
  key: CarrierKey;
  tenants: Tenant[];
  /** Drivers in the address book: seeded users by key, or outside people. */
  drivers: (
    | { actor: "driver" | "secondDriver" | "unverifiedDriver" | "emptyDriver" }
    | { name: string; email: string; phone?: string }
  )[];
};

type CarrierKey =
  | "loneStar"
  | "blueRiver"
  | "redwood"
  | "greatLakes"
  | "redline"
  | "summit";

const DRIVER_NAMES = {
  driver: "Daniel Carter",
  secondDriver: "Maya Patel",
  unverifiedDriver: "Lucas Morgan",
  emptyDriver: "Emma Brooks",
} as const;

/**
 * Realistic small and mid-size carriers: two with their own detention terms,
 * one blocked and one archived so the directory filters have something to
 * show. MC/DOT numbers are fictional.
 */
const CARRIER_PROFILES: CarrierProfile[] = [
  {
    key: "loneStar",
    tenants: ["primary"],
    name: "Lone Star Freight Lines",
    mcNumber: "804512",
    dotNumber: "2291847",
    contactName: "Rosa Delgado",
    contactEmail: "rosa@lonestarfreight.test",
    contactPhone: "+1 512 555 0142",
    dispatchEmail: "dispatch@lonestarfreight.test",
    notes:
      "Dry van and reefer, Texas triangle and I-40. Prefers loads tendered by 3pm.",
    detentionFreeMinutes: 120,
    detentionRateCents: 5000,
    drivers: [
      { actor: "driver" },
      { actor: "unverifiedDriver" },
      {
        name: "Hector Ruiz",
        email: "hector.ruiz@lonestarfreight.test",
        phone: "+1 512 555 0188",
      },
    ],
  },
  {
    key: "blueRiver",
    tenants: ["primary", "secondary"],
    name: "Blue River Carriers",
    mcNumber: "1129034",
    dotNumber: "3384120",
    contactName: "Tom Whitfield",
    contactEmail: "tom@blueriver.test",
    contactPhone: "+1 614 555 0190",
    dispatchEmail: "loads@blueriver.test",
    notes: null,
    drivers: [{ actor: "secondDriver" }],
  },
  {
    key: "redwood",
    tenants: ["primary", "secondary"],
    name: "Redwood Transport",
    mcNumber: "667201",
    dotNumber: "1876552",
    contactName: "Grace Kim",
    contactEmail: "grace@redwoodtransport.test",
    contactPhone: "+1 916 555 0123",
    dispatchEmail: "dispatch@redwoodtransport.test",
    notes: "West coast lanes; 24/7 dispatch.",
    drivers: [
      {
        name: "Noah Williams",
        email: "noah.williams@redwoodtransport.test",
        phone: "+1 916 555 0177",
      },
    ],
  },
  {
    key: "greatLakes",
    tenants: ["primary"],
    name: "Great Lakes Haulers",
    mcNumber: "932118",
    dotNumber: "2754096",
    contactName: "Ben Kowalski",
    contactEmail: "ben@greatlakeshaulers.test",
    contactPhone: "+1 312 555 0165",
    dispatchEmail: "dispatch@greatlakeshaulers.test",
    notes: null,
    detentionFreeMinutes: 180,
    detentionRateCents: null,
    drivers: [{ actor: "emptyDriver" }],
  },
  {
    key: "redline",
    tenants: ["primary"],
    name: "Redline Logistics",
    mcNumber: "550873",
    dotNumber: "1650331",
    status: "blocked",
    contactName: null,
    contactEmail: null,
    contactPhone: null,
    dispatchEmail: "ops@redlinelogistics.test",
    notes:
      "Blocked after two missed pickups and an expired insurance certificate.",
    drivers: [],
  },
  {
    key: "summit",
    tenants: ["primary"],
    name: "Summit Express",
    mcNumber: "410992",
    dotNumber: null,
    archivedAt: new Date("2026-06-01T00:00:00Z"),
    contactName: "Leo Grant",
    contactEmail: null,
    contactPhone: "+1 303 555 0109",
    dispatchEmail: null,
    notes: "Ceased operations.",
    drivers: [],
  },
];

/** Which carrier employs the driver a seeded request went to; null for an own driver. */
function carrierForRecipient(recipient: SeedRecipient): CarrierKey | null {
  if (recipient.email === "fleet") {
    const { employer } = FLEET_DRIVERS[recipient.fleetDriver];

    return employer.kind === "carrier" ? employer.carrier : null;
  }

  const carrierByPersona = {
    driver: "loneStar",
    unverifiedDriver: "loneStar",
    secondDriver: "blueRiver",
    other: "redwood",
  } as const;

  return carrierByPersona[recipient.email];
}

/** The primary organization's fleet drivers who work for a carrier, in its address book. */
function fleetCarrierDrivers(key: CarrierKey, tenant: Tenant) {
  if (tenant !== "primary") {
    return [];
  }

  return fleetDriverEntries().flatMap(([, driver]) =>
    driver.employer.kind === "carrier" && driver.employer.carrier === key
      ? [{ name: driver.name, email: driver.email, phone: driver.phone }]
      : []
  );
}

export type SeedCarriers = {
  /** The carrier of a scenario's load, or null when the organization moves it itself. */
  carrierIdFor: (scenario: SeedScenario, index: number) => string | null;
  /** The carrier's detention terms as copied onto a load assigned to it. */
  termsFor: (carrierId: string | null) => {
    carrierDetentionFreeMinutes: number | null;
    carrierDetentionRateCents: number | null;
  };
  carrierCount: number;
  driverCount: number;
};

export async function seedCarriers(
  tx: CarrierSeedTx,
  actors: SeedActors
): Promise<SeedCarriers> {
  const rows = CARRIER_PROFILES.flatMap(
    ({ tenants, drivers: _drivers, key: _key, ...profile }) =>
      tenants.map((tenant) => ({
        ...profile,
        organizationId: actors.organizations[tenant],
        createdBy: actors.broker.id,
      }))
  );

  const inserted = await tx.insert(carriers).values(rows).returning();

  const idOf = (tenant: Tenant, key: CarrierKey) => {
    const name = CARRIER_PROFILES.find((profile) => profile.key === key)?.name;

    const carrier = inserted.find(
      (row) =>
        row.organizationId === actors.organizations[tenant] && row.name === name
    );

    return carrier?.id ?? null;
  };

  const driverRows = CARRIER_PROFILES.flatMap((profile) =>
    profile.tenants.flatMap((tenant) => {
      const carrierId = idOf(tenant, profile.key);

      return carrierId === null
        ? []
        : [...profile.drivers, ...fleetCarrierDrivers(profile.key, tenant)].map(
            (driver) => ({
              organizationId: actors.organizations[tenant],
              carrierId,
              ...("actor" in driver
                ? {
                    name: DRIVER_NAMES[driver.actor],
                    email: actors[driver.actor].email,
                  }
                : driver),
            })
          );
    })
  );

  await tx.insert(carrierDrivers).values(driverRows);

  return {
    termsFor: (carrierId) => {
      const carrier = inserted.find((row) => row.id === carrierId);

      return {
        carrierDetentionFreeMinutes: carrier?.detentionFreeMinutes ?? null,
        carrierDetentionRateCents: carrier?.detentionRateCents ?? null,
      };
    },
    carrierCount: inserted.length,
    driverCount: driverRows.length,
    // Own-driver loads have no carrier. Loads offered to a driver go to that
    // driver's carrier; of the rest, every third waits on Great Lakes and the
    // others have no carrier yet.
    carrierIdFor: (scenario, index) => {
      if (scenario.rosterDriver !== undefined || scenario.forOwnDrivers) {
        return null;
      }

      const recipient = scenario.request ?? scenario.previousRequest;

      if (recipient) {
        const carrier = carrierForRecipient(recipient);

        return carrier === null ? null : idOf(scenario.tenant, carrier);
      }

      return index % 3 === 0 ? idOf(scenario.tenant, "greatLakes") : null;
    },
  };
}
