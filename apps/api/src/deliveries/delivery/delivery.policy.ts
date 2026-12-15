import { Injectable } from "@nestjs/common";

import type {
  Delivery,
  DriverRequest,
  RequestEmailDispatch,
} from "@/core/database/schemas";

import {
  DeliveryStatus,
  DeliveryStopType,
  DriverRequestState,
  RequestEmailDispatchStatus,
} from "../delivery.enums";
import { DeliveryAction } from "./delivery-action.types";
import type { DeliveryAction as DeliveryActionType } from "./delivery-action.types";
import type {
  DeliveryActionContext,
  DeliveryReadinessIssue,
  DeliveryStopPolicyInput,
} from "./delivery-policy.types";

/**
 * Computes state-eligible actions for delivery edits, stop changes and
 * progress, cancellation, and request actions. This does not authorize an actor
 * or validate operation-specific input.
 */
export function isDeliveryOpen(status: Delivery["status"]): boolean {
  return (
    status !== DeliveryStatus.Completed && status !== DeliveryStatus.Cancelled
  );
}

/**
 * Shared status gate for completion discovery and execution. Completion is
 * allowed while awaiting a driver or active; driver acceptance is not needed.
 */
export function canCompleteStatus(status: Delivery["status"]): boolean {
  return (
    status === DeliveryStatus.AwaitingDriver || status === DeliveryStatus.Active
  );
}

/**
 * Shared status gate for stop progress discovery and locked milestone writes.
 */
export function canRecordStopProgress(status: Delivery["status"]): boolean {
  return (
    status === DeliveryStatus.AwaitingDriver || status === DeliveryStatus.Active
  );
}

/**
 * Shared completion prerequisite for action discovery and locked writes.
 * Requires pickup and drop-off stops, with every current stop departed; an
 * empty stop plan cannot complete.
 */
export function hasDepartedStops(
  stops: readonly Pick<DeliveryStopPolicyInput, "type" | "departedAt">[]
): boolean {
  return (
    stops.some((stop) => stop.type === DeliveryStopType.Pickup) &&
    stops.some((stop) => stop.type === DeliveryStopType.Dropoff) &&
    stops.every((stop) => stop.departedAt !== null)
  );
}

/**
 * Shared send-request readiness check for discovery and locked writes. Returns
 * the first existing validation message, or null; submitted replacement plans
 * and recipient identity are validated separately.
 */
export function readyStopsIssue(
  stops: readonly Omit<DeliveryStopPolicyInput, "departedAt">[]
): DeliveryReadinessIssue | null {
  if (
    !stops.some((stop) => stop.type === DeliveryStopType.Pickup) ||
    !stops.some((stop) => stop.type === DeliveryStopType.Dropoff)
  ) {
    return "A driver request requires at least one pickup and one drop-off";
  }

  for (const stop of stops) {
    if (
      !stop.locationName?.trim() ||
      !stop.street?.trim() ||
      !stop.city?.trim() ||
      !stop.country?.trim()
    ) {
      return "Every stop needs a location name, street, city, and country";
    }

    if (
      stop.appointmentStart &&
      stop.appointmentEnd &&
      stop.appointmentEnd.getTime() <= stop.appointmentStart.getTime()
    ) {
      return "Appointment end must be after appointment start";
    }
  }

  return null;
}

/**
 * Shared revoke-request rule. Pending and accepted requests are active; null,
 * declined, and revoked requests are not.
 */
export function isActiveRequest(
  request: Pick<DriverRequest, "state"> | null | undefined
): boolean {
  return (
    request?.state === DriverRequestState.Pending ||
    request?.state === DriverRequestState.Accepted
  );
}

/**
 * Read-time expiry: a request is expired from its expiry instant onward. No job
 * changes its state, so every reader evaluates it against the current time.
 */
export function isRequestExpired(expiresAt: Date | null, now: Date): boolean {
  return expiresAt !== null && expiresAt <= now;
}

/**
 * Shared retry-request rule. Only pending requests qualify; accepted requests
 * remain active for revocation but cannot have their email retried.
 */
export function isPendingRequest(
  request: Pick<DriverRequest, "state"> | null | undefined
): boolean {
  return request?.state === DriverRequestState.Pending;
}

/**
 * Shared retry-email check for the latest dispatch only. Missing, queued, sent,
 * and other non-failed statuses do not permit a retry.
 */
export function hasFailedEmailDispatch(
  status: RequestEmailDispatch["status"] | null | undefined
): boolean {
  return status === RequestEmailDispatchStatus.Failed;
}

@Injectable()
export class DeliveryPolicy {
  /**
   * Composes state rules. This point-in-time UI hint does not authorize
   * execution.
   */
  availableActions(context: DeliveryActionContext): DeliveryActionType[] {
    if (!isDeliveryOpen(context.status)) {
      return [];
    }

    const actions: DeliveryActionType[] = [
      DeliveryAction.Edit,
      DeliveryAction.ReplaceStops,
      DeliveryAction.Cancel,
    ];

    if (readyStopsIssue(context.stops) === null) {
      actions.push(DeliveryAction.SendRequest);
    }

    if (isActiveRequest(context.request)) {
      actions.push(DeliveryAction.RevokeRequest);
    }

    if (
      isPendingRequest(context.request) &&
      !context.request?.expired &&
      hasFailedEmailDispatch(context.request?.emailStatus)
    ) {
      actions.push(DeliveryAction.RetryEmail);
    }

    if (canCompleteStatus(context.status) && hasDepartedStops(context.stops)) {
      actions.push(DeliveryAction.Complete);
    }

    if (canRecordStopProgress(context.status)) {
      actions.push(DeliveryAction.RecordStopProgress);
    }

    return actions;
  }
}
