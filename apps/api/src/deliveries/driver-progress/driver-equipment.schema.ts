import { z } from "zod";

import { equipmentNumberSchema } from "../delivery/carrier-pay";

/** Both numbers as the driver sees them on the equipment; null clears one. */
export const driverEquipmentNumbersSchema = z.strictObject({
  truckNumber: equipmentNumberSchema.unwrap(),
  trailerNumber: equipmentNumberSchema.unwrap(),
});

export type DriverEquipmentNumbers = z.infer<
  typeof driverEquipmentNumbersSchema
>;

export const driverEquipmentNumbersResponseSchema = z.object({
  requestId: z.uuid(),
  deliveryId: z.uuid(),
  truckNumber: z.string().nullable(),
  trailerNumber: z.string().nullable(),
});
