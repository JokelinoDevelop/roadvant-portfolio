import type { DeliveryListItem } from "../deliveries.types";

export type DeliveryQuickAction =
  | "send_request"
  | "record_arrival"
  | "record_departure"
  | "add_stops";

/**
 * What can be done with a load from its row, in priority order. Each needs
 * the row's `allowedActions` to permit it, so a row never offers what the
 * load's page would refuse.
 */
export function deliveryQuickActions(
  row: DeliveryListItem
): { action: DeliveryQuickAction; label: string }[] {
  const allowed = new Set(row.allowedActions);
  const actions: { action: DeliveryQuickAction; label: string }[] = [];

  if (
    allowed.has("send_request") &&
    (row.status === "awaiting_driver" || row.status === "draft")
  ) {
    actions.push({
      action: "send_request",
      label: row.currentRequest ? "Pick another driver" : "Assign driver",
    });
  }

  if (
    allowed.has("record_stop_progress") &&
    row.status === "active" &&
    row.nextStop
  ) {
    actions.push(
      row.nextStop.arrivedAt
        ? { action: "record_departure", label: "Record departure" }
        : { action: "record_arrival", label: "Record arrival" }
    );
  }

  if (
    allowed.has("replace_stops") &&
    row.status === "draft" &&
    row.stopProgress.total === 0
  ) {
    actions.push({ action: "add_stops", label: "Add stops" });
  }

  return actions.slice(0, 2);
}
