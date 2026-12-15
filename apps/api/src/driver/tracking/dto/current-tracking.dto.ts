import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { trackingSessionSchema } from "@/deliveries/tracking/tracking-sessions.service";

const currentTrackingSchema = z.object({
  session: trackingSessionSchema.nullable(),
});

export class CurrentTrackingResponseDto extends createZodDto(
  currentTrackingSchema
) {}

export type CurrentTrackingResponseInput = z.input<
  typeof currentTrackingSchema
>;
