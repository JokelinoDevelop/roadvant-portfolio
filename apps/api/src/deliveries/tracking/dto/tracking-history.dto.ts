import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import { trackingEndReason } from "@/core/database/schemas";

export const TRACKING_POINTS_PAGE_MAX = 500;

export const trackingSessionSummarySchema = z.object({
  id: z.uuid(),
  requestId: z.uuid(),
  driver: z.object({
    id: z.uuid(),
    name: z.string(),
    email: z.email(),
  }),
  startedAt: isoDateTimeSchema,
  endedAt: isoDateTimeSchema.nullable(),
  endReason: z.enum(trackingEndReason.enumValues).nullable(),
});

export const trackingSessionsResponseSchema = z.object({
  data: z.array(trackingSessionSummarySchema),
});

export class TrackingSessionsResponseDto extends createZodDto(
  trackingSessionsResponseSchema
) {}

export type TrackingSessionsResponseInput = z.input<
  typeof trackingSessionsResponseSchema
>;

/** Keyset position: the last returned point's normalized capture time and id. */
const trackingPointsCursorSchema = z.object({
  capturedAt: z.iso.datetime(),
  id: z.uuid(),
});

export type TrackingPointsCursor = z.infer<typeof trackingPointsCursorSchema>;

export function encodeTrackingPointsCursor(cursor: TrackingPointsCursor) {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

function decodeTrackingPointsCursor(value: string, ctx: z.RefinementCtx) {
  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(value, "base64url").toString("utf-8")
    );

    const cursor = trackingPointsCursorSchema.safeParse(decoded);

    if (cursor.success) {
      return cursor.data;
    }
  } catch {
    // Malformed base64/JSON is reported as the same validation issue below.
  }

  ctx.addIssue({ code: "custom", message: "Invalid cursor" });

  return z.NEVER;
}

export const trackingPointsQuerySchema = z.object({
  sessionId: z.uuid().optional(),
  cursor: z
    .string()
    .max(512)
    .transform(decodeTrackingPointsCursor)
    .optional()
    .describe("Opaque nextCursor from the previous page"),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(TRACKING_POINTS_PAGE_MAX)
    .default(TRACKING_POINTS_PAGE_MAX),
});

export class TrackingPointsQueryDto extends createZodDto(
  trackingPointsQuerySchema
) {}

export type TrackingPointsQuery = z.infer<typeof trackingPointsQuerySchema>;

export const trackingHistoryPointSchema = z.object({
  id: z.uuid(),
  sessionId: z.uuid(),
  sequence: z.number().int().nonnegative(),
  capturedAt: isoDateTimeSchema.describe(
    "Capture time normalized to the server timeline (UTC)"
  ),
  latitude: z.number(),
  longitude: z.number(),
  accuracy: z.number().nullable().describe("Reported accuracy in meters"),
});

export const trackingPointsResponseSchema = z.object({
  data: z.array(trackingHistoryPointSchema),
  nextCursor: z
    .string()
    .nullable()
    .describe("Null when this page reached the end of the stored history"),
});

export class TrackingPointsResponseDto extends createZodDto(
  trackingPointsResponseSchema
) {}

export type TrackingPointsResponseInput = z.input<
  typeof trackingPointsResponseSchema
>;
