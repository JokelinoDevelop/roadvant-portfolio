import { z } from "zod";

export const driverCommandSchema = z.strictObject({ commandId: z.uuid() });

export const driverProgressResponseSchema = z.object({
  requestId: z.uuid(),
  deliveryId: z.uuid(),
});

export type DriverCommand = z.infer<typeof driverCommandSchema>;
