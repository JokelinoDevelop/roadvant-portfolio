import { createZodDto } from "nestjs-zod";

import {
  stopTrackingCommandSchema,
  stopTrackingInputSchema,
} from "@/deliveries/tracking/tracking-sessions.service";

// DTO classes need an object shape; enforce the same discriminated command
// contract here and map to its inferred union in the HTTP adapter.
const stopTrackingSchema = stopTrackingInputSchema.refine(
  (value) => stopTrackingCommandSchema.safeParse(value).success,
  { message: "Local stops require clientStoppedAt; recovery uses server time" }
);

export class StopTrackingDto extends createZodDto(stopTrackingSchema) {}
