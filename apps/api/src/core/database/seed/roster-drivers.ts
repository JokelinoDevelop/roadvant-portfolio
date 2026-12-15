import type { DatabaseService } from "@/core/database/database.provider";
import { rosterDrivers } from "@/core/database/schemas";
import type { RosterDriverInsert } from "@/core/database/schemas";

import type { SeedActors } from "./actors";
import { fleetDriverEntries } from "./fleet-drivers";
import type { FleetDriverKey } from "./fleet-drivers";
import type { SeedScenario } from "./scenarios";

type RosterDriverSeedTx = Pick<DatabaseService, "insert">;

export type SeedRosterDriverKey =
  | "mayaPatel"
  | "lucasMorgan"
  | "emmaBrooks"
  | "jamalReed"
  | "tonyAlvarez"
  | "diegoSantos"
  | "priyaShah"
  | FleetDriverKey;

type RosterDriverProfile = Omit<
  RosterDriverInsert,
  "organizationId" | "createdBy" | "id" | "email"
> & {
  key: SeedRosterDriverKey;
  tenant: SeedScenario["tenant"];
  /** A seeded driver account, whose app receives the loads, or an outside email. */
  email:
    | { actor: "secondDriver" | "unverifiedDriver" | "emptyDriver" }
    | { address: string };
};

/**
 * The primary organization also runs a few trucks of its own: Maya is on a
 * load, Lucas has an offer waiting, Emma, Jamal and Diego are free, and Tony
 * is archived. For ranking drivers against the open own-driver load picking
 * up in Joliet (CRF-10561): Emma dropped there yesterday, Maya finishes her
 * load there, Lucas has only a home base nearby, Jamal's last drop was in
 * Phoenix and Diego has no location at all. The secondary organization has
 * one driver so tenant isolation has something to hide.
 */
const ROSTER_DRIVER_PROFILES: RosterDriverProfile[] = [
  {
    key: "mayaPatel",
    tenant: "primary",
    name: "Maya Patel",
    email: { actor: "secondDriver" },
    phone: "+1 214 555 0131",
    truckNumber: "T-112",
    trailerNumber: "53-4410",
    notes: "Reefer certified. Prefers Texas and Oklahoma lanes.",
  },
  {
    key: "lucasMorgan",
    tenant: "primary",
    name: "Lucas Morgan",
    email: { actor: "unverifiedDriver" },
    phone: "+1 469 555 0177",
    truckNumber: "T-118",
    trailerNumber: "53-4422",
    homeCity: "Gary",
    homeRegion: "Indiana",
    homeCountry: "United States",
    homeLatitude: 41.593,
    homeLongitude: -87.346,
    homeGeocodeStatus: "resolved",
  },
  {
    key: "emmaBrooks",
    tenant: "primary",
    name: "Emma Brooks",
    email: { actor: "emptyDriver" },
    phone: "+1 817 555 0164",
    truckNumber: "T-121",
  },
  {
    key: "jamalReed",
    tenant: "primary",
    name: "Jamal Reed",
    email: { address: "jamal.reed@cedarridgefreight.test" },
    phone: "+1 972 555 0109",
    truckNumber: "T-125",
    trailerNumber: "48-2207",
    notes: "Flatbed. Not available on Sundays.",
  },
  {
    key: "tonyAlvarez",
    tenant: "primary",
    name: "Tony Alvarez",
    email: { address: "tony.alvarez@cedarridgefreight.test" },
    truckNumber: "T-104",
    archivedAt: new Date("2026-09-30T17:00:00Z"),
    notes: "Retired in September.",
  },
  {
    key: "diegoSantos",
    tenant: "primary",
    name: "Diego Santos",
    email: { address: "diego.santos@cedarridgefreight.test" },
    truckNumber: "T-130",
    notes: "Started this week.",
  },
  {
    key: "priyaShah",
    tenant: "secondary",
    name: "Priya Shah",
    email: { address: "priya.shah@blueriverlogistics.test" },
    truckNumber: "S-07",
  },
];

/** The fleet drivers who drive the primary organization's own trucks. */
function fleetRosterProfiles(): RosterDriverProfile[] {
  return fleetDriverEntries().flatMap(([key, driver]) =>
    driver.employer.kind === "own"
      ? [
          {
            key,
            tenant: "primary" as const,
            name: driver.name,
            email: { address: driver.email },
            phone: driver.phone,
            truckNumber: driver.employer.truckNumber,
            trailerNumber: driver.employer.trailerNumber,
          },
        ]
      : []
  );
}

export type SeedRosterDrivers = {
  /** The roster driver running a scenario's load, or null. */
  rosterDriverIdFor: (scenario: SeedScenario) => string | null;
  /** The unit numbers a roster driver's load carries. */
  equipmentFor: (rosterDriverId: string) => {
    truckNumber: string | null;
    trailerNumber: string | null;
  };
  count: number;
};

export async function seedRosterDrivers(
  tx: RosterDriverSeedTx,
  actors: SeedActors
): Promise<SeedRosterDrivers> {
  const profiles = [...ROSTER_DRIVER_PROFILES, ...fleetRosterProfiles()];

  const inserted = await tx
    .insert(rosterDrivers)
    .values(
      profiles.map(({ key: _key, tenant, email, ...profile }) => ({
        ...profile,
        email: "actor" in email ? actors[email.actor].email : email.address,
        organizationId: actors.organizations[tenant],
        createdBy: actors.broker.id,
      }))
    )
    .returning();

  const idByKey = new Map(
    profiles.map((profile) => [
      profile.key,
      inserted.find(
        (row) =>
          row.organizationId === actors.organizations[profile.tenant] &&
          row.name === profile.name
      )?.id,
    ])
  );

  return {
    rosterDriverIdFor: (scenario) =>
      scenario.rosterDriver === undefined
        ? null
        : (idByKey.get(scenario.rosterDriver) ?? null),
    equipmentFor: (rosterDriverId) => {
      const driver = inserted.find((row) => row.id === rosterDriverId);

      return {
        truckNumber: driver?.truckNumber ?? null,
        trailerNumber: driver?.trailerNumber ?? null,
      };
    },
    count: inserted.length,
  };
}
