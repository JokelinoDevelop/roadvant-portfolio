import { z } from "zod";

import { deliveryListSearchSchema } from "./delivery-list-search";

/**
 * The load page's tabs: the stops with the map and its route replay, the
 * paperwork, the money, and what happened (`history`, shown as Activity:
 * the event log beside the trip's figures).
 */
export const deliveryDetailTabs = [
  "overview",
  "documents",
  "charges",
  "history",
] as const;

export type DeliveryDetailTab = (typeof deliveryDetailTabs)[number];

export const deliveryDetailSearchSchema = deliveryListSearchSchema.extend({
  // The open tab; an unknown one falls back to the overview.
  // oxlint-disable-next-line promise/prefer-await-to-then
  tab: z.enum(deliveryDetailTabs).catch("overview").default("overview"),
  // How many pages of activity are on screen, newest first.
  // Zod catch supplies a fallback for invalid URL input, not a Promise handler.
  // oxlint-disable-next-line promise/prefer-await-to-then
  activityPage: z.coerce.number().int().min(1).catch(1).default(1),
  // A one-time request to open this stop's editor, e.g. after duplicating.
  editStop: z.preprocess(
    (value) => (z.uuid().safeParse(value).success ? value : undefined),
    z.uuid().optional()
  ),
  // A one-time request to open the driver request dialog, for a load created
  // with a carrier whose driver is still to be asked.
  assignDriver: z.preprocess(
    (value) => (value === true ? value : undefined),
    z.literal(true).optional()
  ),
  // The chat with the driver is open: docked beside the detail on wide
  // screens, a sheet otherwise. Anything but `true` reads as closed.
  chat: z.preprocess((value) => value === true, z.boolean()).default(false),
  // Absent means the full recorded history; an invalid id falls back to it.
  trackingSession: z.preprocess(
    (value) => (z.uuid().safeParse(value).success ? value : undefined),
    z.uuid().optional()
  ),
  // A moment to open the route replay at, such as a stop arrival; invalid
  // input is dropped.
  replayAt: z.preprocess(
    (value) => (z.iso.datetime().safeParse(value).success ? value : undefined),
    z.iso.datetime().optional()
  ),
});
