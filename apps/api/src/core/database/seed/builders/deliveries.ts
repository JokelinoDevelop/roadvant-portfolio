import { offsetByHours } from "@/common/utils/date";
import { DeliveryInsert } from "@/core/database/schemas";
import type { SeedActors } from "@/core/database/seed/actors";
import type { SeedScenario } from "@/core/database/seed/scenarios";
import { METERS_PER_MILE } from "@/deliveries/delivery/load-details";

import type { SeedCarriers } from "../carriers";
import type { SeedCustomers } from "../customers";
import { laneOf } from "../facilities";
import type { SeedRosterDrivers } from "../roster-drivers";
import { seedRouteColumns } from "./routes";
import { originFacilityIndex } from "./stops";

/** A plausible dry-van line-haul rate, in cents per mile. */
const RATE_CENTS_PER_MILE = 245;

/**
 * One freight profile per lane, by lane index; the notes repeat the
 * structured details as a broker would.
 */
const LOAD_PROFILES = [
  {
    notes:
      "Dry van, 53 ft. 24 pallets of corrugated packaging; 32,400 lb. Keep freight dry and secure with load bars.",
    details: { palletCount: 24, weightLb: 32_400 },
    equipmentType: "dry_van",
    trailerLengthFt: 53,
  },
  {
    notes:
      "Dry van, 53 ft. 18 pallets of boxed home goods; 21,600 lb. No floor loading. Confirm pallet count at pickup.",
    details: { palletCount: 18, weightLb: 21_600 },
    equipmentType: "dry_van",
    trailerLengthFt: 53,
  },
  {
    notes:
      "Dry van, 53 ft. 26 pallets of shelf-stable groceries; 38,200 lb. Food-grade trailer required. No temperature control needed.",
    details: { palletCount: 26, weightLb: 38_200 },
    equipmentType: "dry_van",
    trailerLengthFt: 53,
  },
  {
    notes:
      "Dry van, 53 ft. 22 pallets of boxed appliances; 29,800 lb. Do not double-stack. Straps required.",
    details: { palletCount: 22, weightLb: 29_800 },
    equipmentType: "dry_van",
    trailerLengthFt: 53,
  },
  {
    notes:
      "Dry van, 53 ft. 16 pallets of washers and dryers; 24,500 lb. Load bars between rows.",
    details: { palletCount: 16, weightLb: 24_500 },
    equipmentType: "dry_van",
    trailerLengthFt: 53,
  },
  {
    notes:
      "Flatbed, 48 ft. Bundled rebar and steel studs; 44,000 lb. Chains and edge protectors; tarp on request.",
    details: { palletCount: null, weightLb: 44_000 },
    equipmentType: "flatbed",
    trailerLengthFt: 48,
  },
  {
    notes:
      "Step deck, 48 ft. Lumber units and two pallets of fasteners; 41,500 lb. Tarps required, 8 ft drops.",
    details: { palletCount: 2, weightLb: 41_500 },
    equipmentType: "step_deck",
    trailerLengthFt: 48,
  },
  {
    notes:
      "Reefer, 53 ft. 20 pallets of frozen vegetables; 39,000 lb. Set point −10 °F, continuous. Pulp temperature at pickup.",
    details: { palletCount: 20, weightLb: 39_000 },
    equipmentType: "reefer",
    trailerLengthFt: 53,
  },
  {
    notes:
      "Power only. Hook the customer's loaded 53 ft container trailer at the port warehouse; 36,000 lb of imported apparel.",
    details: { palletCount: null, weightLb: 36_000 },
    equipmentType: "power_only",
    trailerLengthFt: null,
  },
  {
    notes:
      "Reefer, 53 ft. 24 pallets of fresh produce; 40,200 lb. Set point 34 °F. No mixed loads.",
    details: { palletCount: 24, weightLb: 40_200 },
    equipmentType: "reefer",
    trailerLengthFt: 53,
  },
] as const;

function loadProfile(scenario: SeedScenario) {
  const profile =
    LOAD_PROFILES[laneOf(originFacilityIndex(scenario))] ?? LOAD_PROFILES[0];

  return {
    notes: profile.notes,
    details: {
      ...profile.details,
      equipmentType: profile.equipmentType,
      trailerLengthFt: profile.trailerLengthFt,
    },
  };
}

/**
 * Most loads carry a rate near the line-haul average, rounded to $25; every
 * fifth is left for the driver to ask about.
 */
function seedRate(scenario: SeedScenario, index: number) {
  const meters = seedRouteColumns(scenario).drivingDistanceMeters;

  if (index % 5 === 4) {
    return null;
  }

  const miles = meters ? meters / METERS_PER_MILE : 400;

  return Math.round((miles * RATE_CENTS_PER_MILE) / 2500) * 2500;
}

/** Carriers are paid about 85% of the customer's rate, rounded to $25. */
function seedCarrierRate(rateCents: number | null) {
  return rateCents === null
    ? null
    : Math.round((rateCents * 0.85) / 2500) * 2500;
}

/** Unit numbers once a driver accepted; the rest still wait for them. */
function seedEquipmentNumbers(scenario: SeedScenario, index: number) {
  if (scenario.request?.state !== "accepted") {
    return { truckNumber: null, trailerNumber: null };
  }

  return {
    truckNumber: `T-${String(410 + index)}`,
    trailerNumber: `53-${String(8800 + index)}`,
  };
}

export function buildDeliveryRows(
  scenarios: SeedScenario[],
  actors: SeedActors,
  customers: Pick<SeedCustomers, "customerIdFor">,
  carriers: Pick<SeedCarriers, "carrierIdFor" | "termsFor">,
  rosterDrivers: Pick<SeedRosterDrivers, "rosterDriverIdFor" | "equipmentFor">,
  now: Date
): DeliveryInsert[] {
  return scenarios.map((scenario, index) => {
    const rateCents = seedRate(scenario, index);
    const carrierId = carriers.carrierIdFor(scenario, index);
    const rosterDriverId = rosterDrivers.rosterDriverIdFor(scenario);

    // A roster driver brings their own units; a carrier's driver has theirs.
    const loadEquipment = () => {
      if (rosterDriverId !== null) {
        return rosterDrivers.equipmentFor(rosterDriverId);
      }

      return carrierId === null
        ? { truckNumber: null, trailerNumber: null }
        : seedEquipmentNumbers(scenario, index);
    };

    return {
      organizationId: actors.organizations[scenario.tenant],
      customerId: customers.customerIdFor(
        scenario.tenant,
        originFacilityIndex(scenario)
      ),
      loadNumber: scenario.loadNumber,
      customerReference: `PO-${String(480_100 + index)}`,
      // The carrier's own load (PRO) number; a load without a carrier has none.
      carrierReference:
        carrierId === null ? null : `PRO-${String(5_830_200 + index)}`,
      status: scenario.status,
      ...loadProfile(scenario).details,
      notes: loadProfile(scenario).notes,
      ...seedRouteColumns(scenario),
      rateCents,
      carrierId,
      carrierRateCents: carrierId === null ? null : seedCarrierRate(rateCents),
      ...carriers.termsFor(carrierId),
      rosterDriverId,
      ...loadEquipment(),
      createdBy: actors.broker.id,
      completedAt:
        scenario.completedHours === undefined
          ? undefined
          : offsetByHours(now, scenario.completedHours),
      completedBy:
        scenario.completedHours === undefined ? undefined : actors.broker.id,
      cancelledAt:
        scenario.cancelledHours === undefined
          ? undefined
          : offsetByHours(now, scenario.cancelledHours),
      cancelledBy:
        scenario.cancelledHours === undefined ? undefined : actors.broker.id,
      createdAt: offsetByHours(
        now,
        Math.min(-96, (scenario.request?.createdHours ?? -48) - 1)
      ),
      updatedAt: offsetByHours(
        now,
        scenario.updatedHours ??
          Math.min(-96, (scenario.request?.createdHours ?? -48) - 1)
      ),
    };
  });
}
