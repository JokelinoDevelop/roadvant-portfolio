import { z } from "zod";

export const trackingCommandDataSchema = z.record(z.string(), z.json());

export type TrackingCommandData = z.infer<typeof trackingCommandDataSchema>;
