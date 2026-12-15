import type { DeliveryStop } from "../deliveries.types";

/** What a delay notice is about: the stop running late and its live estimate. */
export type DelayNotice = {
  stop: DeliveryStop;
  /** "Aurora Distribution Center", as the dispatcher knows the stop. */
  place: string;
  /** The truck's live ETA; null while it is not reporting, so one is typed. */
  etaAt: string | null;
};
