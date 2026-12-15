import { z } from "zod";

import {
  trackingClientTimeSchema,
  trackingUuidSchema,
} from "./tracking-session.schema";

export const trackingPointSchema = z.strictObject({
  sequence: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  clientCapturedAt: trackingClientTimeSchema,
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().nonnegative().nullable(),
});

export type TrackingPointInput = z.infer<typeof trackingPointSchema>;

// Per-point validation is deliberately deferred for partial acknowledgments.
// Express's 100 KiB JSON parser limit bounds the complete decoded request.
export const trackingSequenceSchema = z.object({
  sequence: trackingPointSchema.shape.sequence,
});

export const uploadTrackingPointsSchema = z.strictObject({
  installationId: trackingUuidSchema,
  // Avoid recursive item parsing here: malformed/deep items must reach the
  // shallow per-point validator without failing valid neighboring fixes.
  points: z.array(z.unknown()).max(500),
});

export const trackingUploadResultSchema = z.object({
  acknowledged: z.array(z.number()),
  rejected: z.array(
    z.object({
      index: z.number().int().nonnegative(),
      sequence: z.number().nullable(),
      code: z.enum([
        "invalid_point",
        "before_start",
        "future_point",
        "after_cutoff",
        "sequence_conflict",
      ]),
    })
  ),
});

export type UploadTrackingPointsInput = z.infer<
  typeof uploadTrackingPointsSchema
>;

export type TrackingUploadResult = z.infer<typeof trackingUploadResultSchema>;
