import { MAX_EQUIPMENT_NUMBER_LENGTH } from "@roadvant/shared/carriers";
import { z } from "zod";

import { RATE_INPUT_PATTERN } from "./delivery-rate";
import { loadDetailFields } from "./load-details";

export const rateInput = z
  .string()
  .trim()
  .regex(RATE_INPUT_PATTERN, "Enter dollars, e.g. 2450 or 2450.50");

/** A truck or trailer unit number as painted; "" means not recorded. */
const equipmentNumberInput = z.string().trim().max(MAX_EQUIPMENT_NUMBER_LENGTH);

/**
 * Bounds for what *this form* accepts. They are not a statement about what the
 * API stores, so they must never be applied to values coming back from the
 * server — see `deliveryDetailsToFormValues`, which normalises without validating.
 */
export const deliveryFieldsSchema = z.object({
  customerId: z.uuid("Select a customer"),
  loadNumber: z.string().trim().min(1, "Enter a load number").max(100),
  customerReference: z.string().trim().max(200),
  carrierReference: z.string().trim().max(200),
  notes: z.string().trim().max(500),
  rate: rateInput,
  /** "" means no carrier: the organization moves the load with its own drivers. */
  carrierId: z.union([z.literal(""), z.uuid("Select a carrier")]),
  /** The organization's own driver who runs the load; "" for none. Never with a carrier. */
  rosterDriverId: z.union([z.literal(""), z.uuid("Select a driver")]),
  /** What the broker pays the carrier. */
  carrierRate: rateInput,
  truckNumber: equipmentNumberInput,
  trailerNumber: equipmentNumberInput,
  ...loadDetailFields,
});

export type DeliveryFieldsValues = z.infer<typeof deliveryFieldsSchema>;

export const emptyDeliveryFields: DeliveryFieldsValues = {
  customerId: "",
  carrierReference: "",
  customerReference: "",
  loadNumber: "",
  notes: "",
  rate: "",
  carrierId: "",
  rosterDriverId: "",
  carrierRate: "",
  truckNumber: "",
  trailerNumber: "",
  equipmentType: "",
  palletCount: "",
  trailerLengthFt: "",
  weightLb: "",
};
