import { checkInStatus } from "../check-ins/check-in-status";
import type { DeliveryListItem } from "../deliveries.types";
import type { DeliveryDetailTab } from "../shared/delivery-detail-search";
import { deliveryQuickActions } from "../table/deliveries-quick-actions";
import type { DeliveryQuickAction } from "../table/deliveries-quick-actions";
import { leadingReason } from "./attention-groups";

/** A location this recent means the truck reports where it is by itself. */
const LOCATION_FRESH_MS = 15 * 60_000;

/**
 * The one thing a load's row offers as a button: what answers the reason it
 * needs attention, else the step the office still has to record by hand.
 */
export type RowAction =
  /** Opens one of the load's dialogs: assign a driver, record a stop time. */
  | { kind: "quick"; action: DeliveryQuickAction; label: string }
  /** Asks the driver, on their phone, how the load is going. */
  | { kind: "check_in" }
  /** Opens the chat with the driver. */
  | { kind: "chat" }
  /** Opens the load where the thing to deal with is. */
  | { kind: "open"; label: string; tab: DeliveryDetailTab };

/** Whether the truck reported its position in the last few minutes. */
export function isReportingLocation(
  { tracking }: Pick<DeliveryListItem, "tracking">,
  now: number
) {
  const lastAt = tracking?.lastLocationAt ?? null;

  return lastAt !== null && now - Date.parse(lastAt) < LOCATION_FRESH_MS;
}

/**
 * Null when nothing waits on the office, and before the client clock is
 * known (SSR, hydration) for the steps that depend on how fresh a location
 * is.
 */
export function rowAction(
  row: DeliveryListItem,
  now: number | null
): RowAction | null {
  if (row.status === "cancelled") {
    return null;
  }

  if (row.status === "completed") {
    return closeOutAction(row);
  }

  const quick = deliveryQuickActions(row);

  const find = (...actions: DeliveryQuickAction[]) =>
    quick.find(({ action }) => actions.includes(action));

  if (row.status !== "active") {
    // A driver is given from the row's driver cell, not from a button here.
    const next = find("add_stops");

    return next ? { kind: "quick", ...next } : null;
  }

  const group = leadingReason(row)?.group ?? null;

  if (group === "messages") {
    return { kind: "chat" };
  }

  if (group === "stop_times") {
    return { kind: "open", label: "Review", tab: "overview" };
  }

  if (now === null) {
    return null;
  }

  const record = find("record_arrival", "record_departure");
  const reporting = isReportingLocation(row, now);

  // A truck that reports its position records its own arrivals; the office
  // records them only for one that has gone quiet.
  if (!reporting) {
    return record ? { kind: "quick", ...record } : null;
  }

  const late = group === "late" || group === "running_late";

  return late && canAskDriver(row, now) ? { kind: "check_in" } : null;
}

/** Whoever may record stop progress may ask, while no check-in waits. */
function canAskDriver(row: DeliveryListItem, now: number) {
  return (
    row.allowedActions.includes("record_stop_progress") &&
    row.currentRequest?.state === "accepted" &&
    checkInStatus(row.latestCheckIn, now).kind !== "waiting"
  );
}

function closeOutAction(row: DeliveryListItem): RowAction | null {
  const kinds = new Set(row.attentionReasons.map(({ kind }) => kind));

  if (kinds.has("missing_proof_of_delivery")) {
    return { kind: "open", label: "Add proof", tab: "documents" };
  }

  return kinds.has("detention_to_review")
    ? { kind: "open", label: "Review charge", tab: "charges" }
    : null;
}

/**
 * What a delivered load still needs before it can be invoiced, in a few
 * words; null when nothing is open on it.
 */
export function closeOutNeeds(row: Pick<DeliveryListItem, "attentionReasons">) {
  const kinds = new Set(row.attentionReasons.map(({ kind }) => kind));
  const needs: string[] = [];

  if (kinds.has("missing_proof_of_delivery")) {
    needs.push("Proof of delivery missing");
  }

  if (kinds.has("detention_to_review")) {
    needs.push(needs.length > 0 ? "a charge to review" : "Charge to review");
  }

  return needs.length > 0 ? needs.join(" and ") : null;
}
