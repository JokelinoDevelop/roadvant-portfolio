import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import {
  uploadTrackingPointsSchema,
  trackingUploadResultSchema,
} from "@/deliveries/tracking/tracking-points.service";

export class UploadTrackingPointsDto extends createZodDto(
  uploadTrackingPointsSchema
) {}

export class UploadTrackingPointsResponseDto extends createZodDto(
  trackingUploadResultSchema
) {}

export type UploadTrackingPointsResponseInput = z.input<
  typeof trackingUploadResultSchema
>;
