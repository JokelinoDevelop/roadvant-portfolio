import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import {
  startTrackingSchema,
  trackingSessionSchema,
} from "@/deliveries/tracking/tracking-sessions.service";

export class StartTrackingDto extends createZodDto(startTrackingSchema) {}

export class TrackingSessionResponseDto extends createZodDto(
  trackingSessionSchema
) {}

export type TrackingSessionResponseInput = z.input<
  typeof trackingSessionSchema
>;
