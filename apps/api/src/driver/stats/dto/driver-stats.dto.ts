import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const driverStatsResponseSchema = z.object({
  /** Deliveries the driver completed this calendar month. */
  completedDeliveries: z.number().int().nonnegative(),
  /** Routed driving miles of those deliveries; routes not yet computed add none. */
  miles: z.number().int().nonnegative(),
  /** Share (0–1) of arrivals that met their window; null with no timed arrivals. */
  onTimeRate: z.number().min(0).max(1).nullable(),
});

export class DriverStatsResponseDto extends createZodDto(
  driverStatsResponseSchema
) {}

export type DriverStatsResponseInput = z.input<
  typeof driverStatsResponseSchema
>;
