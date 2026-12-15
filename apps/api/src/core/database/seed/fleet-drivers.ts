import { users } from "@/core/database/schemas";

import type { SeedTx } from "./seeded-graph";

/** Carriers that employ fleet drivers; the rest drive the organization's own trucks. */
type FleetEmployer =
  | { kind: "own"; truckNumber: string; trailerNumber: string | null }
  | {
      kind: "carrier";
      carrier: "loneStar" | "greatLakes" | "redwood" | "blueRiver";
    };

type FleetDriverProfile = {
  name: string;
  email: string;
  phone: string;
  employer: FleetEmployer;
};

/**
 * The drivers behind the primary organization's busy day: one tracking
 * session each, since a driver tracks one load at a time. Own drivers are on
 * the roster with their trucks; carrier drivers are in their carrier's
 * address book. They have no login: their app is simulated by the seed.
 */
export const FLEET_DRIVERS = {
  rayHolt: {
    name: "Ray Holt",
    email: "ray.holt@cedarridgefreight.test",
    phone: "+1 615 555 0141",
    employer: { kind: "own", truckNumber: "T-140", trailerNumber: "53-4501" },
  },
  keishaMoore: {
    name: "Keisha Moore",
    email: "keisha.moore@cedarridgefreight.test",
    phone: "+1 901 555 0142",
    employer: { kind: "own", truckNumber: "T-141", trailerNumber: "53-4502" },
  },
  andreDubois: {
    name: "Andre Dubois",
    email: "andre.dubois@cedarridgefreight.test",
    phone: "+1 956 555 0143",
    employer: { kind: "own", truckNumber: "T-142", trailerNumber: "48-2210" },
  },
  samuelOkoro: {
    name: "Samuel Okoro",
    email: "samuel.okoro@cedarridgefreight.test",
    phone: "+1 214 555 0144",
    employer: { kind: "own", truckNumber: "T-143", trailerNumber: "53-4503" },
  },
  linaPark: {
    name: "Lina Park",
    email: "lina.park@cedarridgefreight.test",
    phone: "+1 901 555 0145",
    employer: { kind: "own", truckNumber: "T-144", trailerNumber: "53-4504" },
  },
  frankRusso: {
    name: "Frank Russo",
    email: "frank.russo@cedarridgefreight.test",
    phone: "+1 210 555 0146",
    employer: { kind: "own", truckNumber: "T-145", trailerNumber: "48-2211" },
  },
  tashaGreen: {
    name: "Tasha Green",
    email: "tasha.green@cedarridgefreight.test",
    phone: "+1 404 555 0147",
    employer: { kind: "own", truckNumber: "T-146", trailerNumber: "53-4505" },
  },
  victorNguyen: {
    name: "Victor Nguyen",
    email: "victor.nguyen@cedarridgefreight.test",
    phone: "+1 909 555 0148",
    employer: { kind: "own", truckNumber: "T-147", trailerNumber: "53-4506" },
  },
  paulBecker: {
    name: "Paul Becker",
    email: "paul.becker@cedarridgefreight.test",
    phone: "+1 209 555 0149",
    employer: { kind: "own", truckNumber: "T-150", trailerNumber: "53-4507" },
  },
  oscarReyes: {
    name: "Oscar Reyes",
    email: "oscar.reyes@cedarridgefreight.test",
    phone: "+1 909 555 0150",
    employer: { kind: "own", truckNumber: "T-148", trailerNumber: "53-4508" },
  },
  hannahSato: {
    name: "Hannah Sato",
    email: "hannah.sato@cedarridgefreight.test",
    phone: "+1 901 555 0151",
    employer: { kind: "own", truckNumber: "T-149", trailerNumber: "53-4509" },
  },
  wadeCollins: {
    name: "Wade Collins",
    email: "wade.collins@lonestarfreight.test",
    phone: "+1 512 555 0152",
    employer: { kind: "carrier", carrier: "loneStar" },
  },
  luisGarza: {
    name: "Luis Garza",
    email: "luis.garza@lonestarfreight.test",
    phone: "+1 512 555 0153",
    employer: { kind: "carrier", carrier: "loneStar" },
  },
  bobbyFields: {
    name: "Bobby Fields",
    email: "bobby.fields@lonestarfreight.test",
    phone: "+1 512 555 0154",
    employer: { kind: "carrier", carrier: "loneStar" },
  },
  kevinBrandt: {
    name: "Kevin Brandt",
    email: "kevin.brandt@greatlakeshaulers.test",
    phone: "+1 312 555 0155",
    employer: { kind: "carrier", carrier: "greatLakes" },
  },
  meganWalsh: {
    name: "Megan Walsh",
    email: "megan.walsh@greatlakeshaulers.test",
    phone: "+1 312 555 0156",
    employer: { kind: "carrier", carrier: "greatLakes" },
  },
  arjunMehta: {
    name: "Arjun Mehta",
    email: "arjun.mehta@redwoodtransport.test",
    phone: "+1 916 555 0157",
    employer: { kind: "carrier", carrier: "redwood" },
  },
  colleenShaw: {
    name: "Colleen Shaw",
    email: "colleen.shaw@redwoodtransport.test",
    phone: "+1 916 555 0158",
    employer: { kind: "carrier", carrier: "redwood" },
  },
  derekSimmons: {
    name: "Derek Simmons",
    email: "derek.simmons@blueriver.test",
    phone: "+1 614 555 0159",
    employer: { kind: "carrier", carrier: "blueRiver" },
  },
} as const satisfies Record<string, FleetDriverProfile>;

export type FleetDriverKey = keyof typeof FLEET_DRIVERS;

export type SeedFleetDrivers = {
  /** The user account of a fleet driver. */
  userFor: (key: FleetDriverKey) => { id: string; email: string };
  count: number;
};

/** Fleet drivers by key, in a stable order. */
export function fleetDriverEntries() {
  // SAFETY: FLEET_DRIVERS is a constant object literal, so its own keys are exactly FleetDriverKey.
  return Object.entries(FLEET_DRIVERS) as [
    FleetDriverKey,
    (typeof FLEET_DRIVERS)[FleetDriverKey],
  ][];
}

/** Inserts the fleet drivers' verified user accounts, without credentials. */
export async function seedFleetDrivers(tx: SeedTx): Promise<SeedFleetDrivers> {
  const inserted = await tx
    .insert(users)
    .values(
      fleetDriverEntries().map(([, driver]) => ({
        name: driver.name,
        email: driver.email,
        emailVerified: true,
      }))
    )
    .returning({ id: users.id, email: users.email });

  return {
    userFor: (key) => {
      const user = inserted.find(
        (row) => row.email === FLEET_DRIVERS[key].email
      );

      if (!user) {
        throw new Error(`Fleet driver ${key} was not inserted`);
      }

      return user;
    },
    count: inserted.length,
  };
}
