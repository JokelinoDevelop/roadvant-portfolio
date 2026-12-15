import { z } from "zod";

import type {
  sentStopReasons,
  trackingSessions,
  trackingWarnings,
} from "./tracking-db-schema";

export const timestampSchema = z
  .number()
  .int()
  .nonnegative()
  .max(8_640_000_000_000_000);

/** A stop this phone decides on and later sends to the server. */
export type SentStopReason = (typeof sentStopReasons)[number];

export type TrackingWarning = (typeof trackingWarnings)[number];

export type LocalTrackingSession = typeof trackingSessions.$inferSelect;

/** Identifies one locally retained session within the account that owns it. */
export type TrackingSessionKey = { accountId: string; sessionId: string };

export const startIntentSchema = z.object({
  id: z.uuid(),
  accountId: z.uuid(),
  installationId: z.uuid(),
  requestId: z.uuid(),
  clientStartedAt: timestampSchema,
});

export type TrackingStartIntent = z.infer<typeof startIntentSchema>;

/** Native location callbacks are untrusted input; malformed fixes are dropped. */
export const locationFixSchema = z.object({
  timestamp: timestampSchema,
  coords: z.object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
    accuracy: z.number().finite().nonnegative().nullable(),
  }),
});

export type LocationFix = z.infer<typeof locationFixSchema>;
