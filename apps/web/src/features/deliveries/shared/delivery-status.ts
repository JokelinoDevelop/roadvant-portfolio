import type { DeliveryListItem } from "../deliveries.types";

export type DeliveryStatus = DeliveryListItem["status"];

export const deliveryStatuses = [
  "draft",
  "awaiting_driver",
  "active",
  "completed",
  "cancelled",
] as const satisfies readonly DeliveryStatus[];

export const deliveryStatusLabels: Record<DeliveryStatus, string> = {
  active: "Active",
  awaiting_driver: "Awaiting driver",
  cancelled: "Cancelled",
  completed: "Completed",
  draft: "Draft",
};

/**
 * The quick views above the list. `all` is a view, not a status, so it leads.
 * Labels are the status names as the column words them — one grammar across the
 * row, rather than a lone plural next to five singulars.
 */
export const deliveryStatusViews: {
  label: string;
  value: DeliveryStatus | "all";
}[] = [
  { label: "All", value: "all" },
  { label: deliveryStatusLabels.active, value: "active" },
  { label: deliveryStatusLabels.awaiting_driver, value: "awaiting_driver" },
  { label: deliveryStatusLabels.draft, value: "draft" },
  { label: deliveryStatusLabels.completed, value: "completed" },
  { label: deliveryStatusLabels.cancelled, value: "cancelled" },
];
