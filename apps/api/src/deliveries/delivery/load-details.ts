import { z } from "zod";

import { equipmentType } from "@/core/database/schemas";

/**
 * The structured load details a delivery carries. The same contract on the
 * broker's delivery detail and on every driver read.
 */
export const loadDetailsFields = {
  equipmentType: z.enum(equipmentType.enumValues).nullable(),
  trailerLengthFt: z.number().int().positive().nullable(),
  weightLb: z.number().int().positive().nullable(),
  palletCount: z.number().int().positive().nullable(),
};

type LoadDetails = {
  [Field in keyof typeof loadDetailsFields]: z.output<
    (typeof loadDetailsFields)[Field]
  >;
};

export function toLoadDetails(delivery: LoadDetails): LoadDetails {
  return {
    equipmentType: delivery.equipmentType,
    trailerLengthFt: delivery.trailerLengthFt,
    weightLb: delivery.weightLb,
    palletCount: delivery.palletCount,
  };
}

export const METERS_PER_MILE = 1609.344;

/**
 * Offered pay per driven mile, in US cents. Null when either the rate or the
 * current driving distance is unknown, or the distance is zero.
 */
export function ratePerMileCents(
  rateCents: number | null,
  drivingDistanceMeters: number | null
) {
  if (rateCents === null || !drivingDistanceMeters) {
    return null;
  }

  return Math.round(rateCents / (drivingDistanceMeters / METERS_PER_MILE));
}
