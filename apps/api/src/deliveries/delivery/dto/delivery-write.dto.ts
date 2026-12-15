import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { equipmentType } from "@/core/database/schemas";

import { createStopSchema } from "../../stops/dto/stop-operation.dto";
import { equipmentNumberSchema } from "../carrier-pay";

export const createDeliverySchema = z
  .object({
    customerId: z.uuid(),
    loadNumber: z.string().trim().min(1).max(100),
    customerReference: z.string().trim().max(200).nullable().optional(),
    carrierReference: z.string().trim().max(200).nullable().optional(),
    notes: z.string().trim().max(5000).nullable().optional(),
    /** The customer's rate in US cents. */
    rateCents: z.number().int().min(0).max(100_000_000).nullable().optional(),
    /** An active, non-archived carrier of the organization; null for no carrier. */
    carrierId: z.uuid().nullable().optional(),
    /**
     * A non-archived roster driver of the organization who runs the load; never
     * with a carrier. Their truck and trailer fill the load's unless sent.
     */
    rosterDriverId: z.uuid().nullable().optional(),
    /** What the broker pays the carrier, in US cents. */
    carrierRateCents: z
      .number()
      .int()
      .min(0)
      .max(100_000_000)
      .nullable()
      .optional(),
    /** What the organization pays its own driver, in US cents. */
    driverPayCents: z
      .number()
      .int()
      .min(0)
      .max(100_000_000)
      .nullable()
      .optional(),
    truckNumber: equipmentNumberSchema,
    trailerNumber: equipmentNumberSchema,
    equipmentType: z.enum(equipmentType.enumValues).nullable().optional(),
    /** Trailer length in feet. */
    trailerLengthFt: z.number().int().min(1).max(100).nullable().optional(),
    /** Gross load weight in pounds. */
    weightLb: z.number().int().min(1).max(200_000).nullable().optional(),
    palletCount: z.number().int().min(1).max(100).nullable().optional(),
    stops: z.array(createStopSchema).max(100).optional(),
  })
  .refine((value) => !(value.carrierId && value.rosterDriverId), {
    message: "A delivery has a carrier or a roster driver, not both",
    path: ["rosterDriverId"],
  });

export class CreateDeliveryDto extends createZodDto(createDeliverySchema) {}

export type CreateDeliveryInput = z.infer<typeof createDeliverySchema>;

export const updateDeliverySchema = z
  .object({
    customerId: z.uuid(),
    loadNumber: z.string().trim().min(1).max(100),
    customerReference: z.string().trim().max(200).nullable(),
    carrierReference: z.string().trim().max(200).nullable(),
    notes: z.string().trim().max(5000).nullable(),
    /** The customer's rate in US cents. */
    rateCents: z.number().int().min(0).max(100_000_000).nullable(),
    /** An active, non-archived carrier of the organization; null for no carrier. */
    carrierId: z.uuid().nullable(),
    /**
     * A non-archived roster driver of the organization; null for none. A new
     * driver's truck and trailer replace the load's unless sent too.
     */
    rosterDriverId: z.uuid().nullable(),
    /** What the broker pays the carrier, in US cents. */
    carrierRateCents: z.number().int().min(0).max(100_000_000).nullable(),
    /** What the organization pays its own driver, in US cents. */
    driverPayCents: z.number().int().min(0).max(100_000_000).nullable(),
    truckNumber: equipmentNumberSchema,
    trailerNumber: equipmentNumberSchema,
    equipmentType: z.enum(equipmentType.enumValues).nullable(),
    /** Trailer length in feet. */
    trailerLengthFt: z.number().int().min(1).max(100).nullable(),
    /** Gross load weight in pounds. */
    weightLb: z.number().int().min(1).max(200_000).nullable(),
    palletCount: z.number().int().min(1).max(100).nullable(),
  })
  .partial()
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one delivery field must be provided"
  );

export class UpdateDeliveryDto extends createZodDto(updateDeliverySchema) {}

export type UpdateDeliveryInput = z.infer<typeof updateDeliverySchema>;
