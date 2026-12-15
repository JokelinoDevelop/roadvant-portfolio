import type { DeliveriesControllerListData } from "@roadvant/api-client";

import type { DeliveryListView } from "./delivery-list-views";
import { listViewQuery } from "./delivery-list-views";

type ListApiQuery = NonNullable<DeliveriesControllerListData["query"]>;

/** Every ordering the list offers, as its `sort` URL param. */
export const deliverySorts = [
  "urgency",
  "updated_desc",
  "updated_asc",
  "appointment_asc",
  "appointment_desc",
] as const;

export type DeliverySort = (typeof deliverySorts)[number];

export type DeliverySortField = "urgency" | "updated" | "appointment";

export type DeliverySortDirection = "asc" | "desc";

export const deliverySortFieldLabels: Record<DeliverySortField, string> = {
  appointment: "Next appointment",
  updated: "Last updated",
  urgency: "Most urgent",
};

/** How each direction reads for a field, e.g. "Soonest first". */
export const deliverySortDirectionLabels: Record<
  DeliverySortField,
  Record<DeliverySortDirection, string>
> = {
  appointment: { asc: "Soonest first", desc: "Latest first" },
  updated: { asc: "Oldest first", desc: "Newest first" },
  // One way only: what needs attention leads, then the soonest next stop.
  urgency: {
    asc: "Needs attention first, then soonest",
    desc: "Needs attention first, then soonest",
  },
};

/**
 * The ordering a view uses until someone picks another: views about the next
 * stop's time, and a list narrowed to one day, run soonest first; the open
 * loads lead with what needs attention; every other view newest change
 * first.
 */
export function defaultDeliverySort(
  view: DeliveryListView,
  day?: string
): DeliverySort {
  const { sortBy } = listViewQuery(view, 0);

  if (day !== undefined || sortBy === "nextAppointment") {
    return "appointment_asc";
  }

  return sortBy === "urgency" ? "urgency" : "updated_desc";
}

const sortParts: Record<
  DeliverySort,
  { field: DeliverySortField; direction: DeliverySortDirection }
> = {
  appointment_asc: { direction: "asc", field: "appointment" },
  appointment_desc: { direction: "desc", field: "appointment" },
  updated_asc: { direction: "asc", field: "updated" },
  updated_desc: { direction: "desc", field: "updated" },
  urgency: { direction: "asc", field: "urgency" },
};

export function parseDeliverySort(sort: DeliverySort) {
  return sortParts[sort];
}

export function toDeliverySort(
  field: DeliverySortField,
  direction: DeliverySortDirection
): DeliverySort {
  return field === "urgency" ? "urgency" : `${field}_${direction}`;
}

/** The API's `sortBy` and `sort` for an ordering. */
export function deliverySortQuery(
  sort: DeliverySort
): Pick<ListApiQuery, "sort" | "sortBy"> {
  const { field, direction } = parseDeliverySort(sort);

  if (field === "urgency") {
    return { sortBy: "urgency" };
  }

  return {
    sort: direction,
    sortBy: field === "appointment" ? "nextAppointment" : "updatedAt",
  };
}
