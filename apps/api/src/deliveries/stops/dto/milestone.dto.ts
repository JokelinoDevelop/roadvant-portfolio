import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { StopMilestoneType } from "@/deliveries/delivery.enums";

const SetMilestoneParamsSchema = z.object({
  id: z.uuid(),
  stopId: z.uuid(),
  type: z.enum([StopMilestoneType.Arrival, StopMilestoneType.Departure]),
});

export class SetMilestoneParamsDto extends createZodDto(
  SetMilestoneParamsSchema
) {}

export const setMilestoneSchema = z.object({
  value: z.iso.datetime().nullable(),
});

export class SetMilestoneDto extends createZodDto(setMilestoneSchema) {}
