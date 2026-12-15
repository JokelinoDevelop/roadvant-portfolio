import type {
  Delivery,
  DeliveryStop,
  DriverRequest,
  RequestEmailDispatch,
  StopMilestoneHistory,
} from "@/core/database/schemas";

export const DeliveryStatus = {
  Draft: "draft",
  AwaitingDriver: "awaiting_driver",
  Active: "active",
  Completed: "completed",
  Cancelled: "cancelled",
} as const satisfies Record<string, Delivery["status"]>;

export const DeliveryStopType = {
  Pickup: "pickup",
  Dropoff: "dropoff",
} as const satisfies Record<string, DeliveryStop["type"]>;

export const DriverRequestState = {
  Pending: "pending",
  Accepted: "accepted",
  Declined: "declined",
  Revoked: "revoked",
  Cancelled: "cancelled",
} as const satisfies Record<string, DriverRequest["state"]>;

export const RequestEmailDispatchStatus = {
  Queued: "queued",
  Sending: "sending",
  Sent: "sent",
  Failed: "failed",
  Suppressed: "suppressed",
} as const satisfies Record<string, RequestEmailDispatch["status"]>;

export const StopMilestoneType = {
  Arrival: "arrival",
  Departure: "departure",
} as const satisfies Record<string, StopMilestoneHistory["milestone"]>;

export const StopMoveDirection = {
  Up: "up",
  Down: "down",
} as const;

export const DriverRequestAction = {
  Sent: "sent",
  /** A dispatcher put one of the organization's own drivers on the load. */
  Assigned: "assigned",
  Accepted: DriverRequestState.Accepted,
  Declined: DriverRequestState.Declined,
  Revoked: DriverRequestState.Revoked,
} as const;

export const DeliveryActivityKind = {
  DriverRequest: "driver_request",
  EmailDispatch: "email_dispatch",
  Milestone: "milestone",
} as const;
