import { z } from "zod";

import { trackingEndReason } from "@/core/database/schemas";

// ISO strings keep durable command outcomes identical to HTTP responses.
export const trackingSessionSchema = z.object({
  id: z.uuid(),
  requestId: z.uuid(),
  installationId: z.uuid(),
  serverStartedAt: z.iso.datetime(),
  clientStartedAt: z.iso.datetime(),
  endedAt: z.iso.datetime().nullable(),
  clientStoppedAt: z.iso.datetime().nullable(),
  endReason: z.enum(trackingEndReason.enumValues).nullable(),
});

export type TrackingSessionResponse = z.infer<typeof trackingSessionSchema>;

export const trackingClientTimeSchema = z.iso.datetime({ precision: 3 });

export const trackingUuidSchema = z
  .uuid()
  .transform((value) => value.toLowerCase());

export const startTrackingSchema = z.strictObject({
  sessionId: trackingUuidSchema,
  installationId: trackingUuidSchema,
  clientStartedAt: trackingClientTimeSchema,
});

export type StartTrackingInput = z.infer<typeof startTrackingSchema>;

const localStopReasonSchema = z.enum([
  "driver_stop",
  "startup_failure",
  "authentication_loss",
  "permission_loss",
  "collection_failure",
]);

// The flat input envelope supports DTO classes; the domain command below
// distinguishes recovery from a local stop and is validated by the service.
export const stopTrackingInputSchema = z.strictObject({
  commandId: trackingUuidSchema,
  installationId: trackingUuidSchema,
  clientStoppedAt: trackingClientTimeSchema.optional(),
  reason: z.enum(["device_recovery", ...localStopReasonSchema.options]),
});

export const stopTrackingCommandSchema = z.discriminatedUnion("reason", [
  z.strictObject({
    commandId: trackingUuidSchema,
    installationId: trackingUuidSchema,
    reason: z.literal("device_recovery"),
  }),
  z.strictObject({
    commandId: trackingUuidSchema,
    installationId: trackingUuidSchema,
    clientStoppedAt: trackingClientTimeSchema,
    reason: localStopReasonSchema,
  }),
]);

export type StopTrackingCommand = z.infer<typeof stopTrackingCommandSchema>;
