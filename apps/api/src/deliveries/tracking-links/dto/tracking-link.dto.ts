import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const createTrackingLinkSchema = z.strictObject({
  label: z.string().trim().min(1).max(100).optional(),
  email: z.email().max(254).optional(),
});

export class CreateTrackingLinkDto extends createZodDto(
  createTrackingLinkSchema
) {}

export const trackingLinkSummarySchema = z.strictObject({
  id: z.uuid(),
  label: z.string().nullable(),
  createdAt: isoDateTimeSchema,
  lastViewedAt: isoDateTimeSchema.nullable(),
  viewCount: z.number().int().nonnegative(),
  /**
   * The shareable URL. Null for a link made before URLs could be worked out
   * again; such a link keeps working but can only be revoked.
   */
  url: z.url().nullable(),
});

export type TrackingLinkSummary = z.input<typeof trackingLinkSummarySchema>;

export class TrackingLinkListResponseDto extends createZodDto(
  z.strictObject({ data: z.array(trackingLinkSummarySchema) })
) {}

export const createdTrackingLinkSchema = z.strictObject({
  link: trackingLinkSummarySchema,
  /** The full shareable URL, as on `link.url`. */
  url: z.url(),
  emailStatus: z.enum(["not_requested", "sent", "failed"]),
});

export class CreatedTrackingLinkResponseDto extends createZodDto(
  createdTrackingLinkSchema
) {}

export type CreatedTrackingLink = z.input<typeof createdTrackingLinkSchema>;
