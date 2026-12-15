import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const driverActionResponseSchema = z.object({
  state: z.enum(["accepted", "declined"]),
});

export class DriverActionResponseDto extends createZodDto(
  driverActionResponseSchema
) {}

export type DriverActionResponseInput = z.input<
  typeof driverActionResponseSchema
>;
