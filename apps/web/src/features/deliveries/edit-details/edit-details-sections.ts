import { z } from "zod";

import { deliveryFieldsSchema } from "../shared/delivery-fields-schema";
import type { DeliveryFieldsValues } from "../shared/delivery-fields-schema";

/**
 * The parts of a load the facts panel edits, each in its own small dialog:
 * what is carried and for whom, who runs it with what equipment, and the
 * rates.
 */
export const editDetailsSections = ["load", "assignment", "rates"] as const;

export type EditDetailsSection = (typeof editDetailsSections)[number];

export const editDetailsSectionTitles: Record<EditDetailsSection, string> = {
  assignment: "Driver and equipment",
  load: "Load details",
  rates: "Rates",
};

const { shape } = deliveryFieldsSchema;

/**
 * Each dialog validates only the fields it shows. The others pass through as
 * loaded: a value saved before a bound was tightened must not block a save
 * from a dialog that cannot show or fix it.
 */
export const editDetailsSectionSchemas: Record<
  EditDetailsSection,
  z.ZodType<DeliveryFieldsValues, DeliveryFieldsValues>
> = {
  assignment: z.object({
    ...shape,
    customerId: z.string(),
    customerReference: z.string(),
    loadNumber: z.string(),
    notes: z.string(),
    palletCount: z.string(),
    rate: z.string(),
    weightLb: z.string(),
  }),
  load: z.object({
    ...shape,
    carrierId: z.string(),
    carrierRate: z.string(),
    carrierReference: z.string(),
    rate: z.string(),
    rosterDriverId: z.string(),
    trailerLengthFt: z.string(),
    trailerNumber: z.string(),
    truckNumber: z.string(),
  }),
  rates: z.object({
    ...shape,
    carrierId: z.string(),
    carrierReference: z.string(),
    customerId: z.string(),
    customerReference: z.string(),
    loadNumber: z.string(),
    notes: z.string(),
    palletCount: z.string(),
    rosterDriverId: z.string(),
    trailerLengthFt: z.string(),
    trailerNumber: z.string(),
    truckNumber: z.string(),
    weightLb: z.string(),
  }),
};
