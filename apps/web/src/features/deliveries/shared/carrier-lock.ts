import type { DeliveryDetail } from "../deliveries.types";

/**
 * Why the load's carrier cannot change, or undefined when it can. The API
 * refuses a carrier change while a request is pending (even an expired one,
 * which still has to be revoked) or accepted, because that driver works for
 * the current carrier.
 */
export function carrierLockReason(
  request: DeliveryDetail["currentRequest"]
): string | undefined {
  if (request?.state === "accepted") {
    return "A driver accepted this load. Revoke the assignment to change the carrier.";
  }

  if (request?.state === "pending") {
    return "Revoke the pending driver request to change the carrier.";
  }

  return undefined;
}

/**
 * Why the load's own driver cannot change in an edit, or undefined when it
 * can. Sending the load to another driver from the request panel reassigns
 * a pending offer instead.
 */
export function rosterDriverLockReason(
  request: DeliveryDetail["currentRequest"]
): string | undefined {
  if (request?.state === "accepted") {
    return "The driver accepted this load. Revoke the assignment to change who runs it.";
  }

  if (request?.state === "pending") {
    return "An offer is out to this driver. Send the load to another driver, or revoke the request, to change it.";
  }

  return undefined;
}
