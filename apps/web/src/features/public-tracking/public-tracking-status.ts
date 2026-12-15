import type { PublicTrackingControllerGetResponse } from "@roadvant/api-client";

import type { TrackingStage } from "./public-tracking-progress";

export type PublicTrackingStatus =
  PublicTrackingControllerGetResponse["status"];

/** Shipper-facing wording: the broker's own workflow terms mean nothing here. */
export const publicStatusLabels: Record<PublicTrackingStatus, string> = {
  active: "In transit",
  awaiting_driver: "Being scheduled",
  cancelled: "Cancelled",
  completed: "Delivered",
  draft: "Being planned",
};

/** The stage as the header and the card word it. */
export const trackingStageLabels: Record<TrackingStage, string> = {
  "at-delivery": "At delivery",
  "at-pickup": "At pickup",
  "awaiting-pickup": "Awaiting pickup",
  delivered: "Delivered",
  "on-the-road": "On the road",
};
