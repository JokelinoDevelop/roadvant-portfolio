import type { DeliveriesControllerListData } from "@roadvant/api-client";

import { DEFAULT_PAGE_SIZE } from "@/components/table/page-size-options";

import { deliveryStatuses } from "./delivery-status";

type ListApiQuery = NonNullable<DeliveriesControllerListData["query"]>;

/**
 * Views that pick rows by their next stop's time rather than by status: the
 * board's Today and On site tabs and the Next stop filter.
 */
export const timeViews = [
  "today",
  "today_pickups",
  "today_drops",
  "on_site",
  "arriving",
] as const;

export type TimeView = (typeof timeViews)[number];

/** Every value the list's `status` URL param can take. */
export const deliveryListViews = [
  "attention",
  "snoozed",
  "ongoing",
  "unassigned",
  "closeout",
  "all",
  "history",
  ...deliveryStatuses,
  ...timeViews,
] as const;

export type DeliveryListView = (typeof deliveryListViews)[number];

/**
 * The page the attention count comes from: the attention view's first page
 * with default params, so opening Needs attention reuses its cache.
 */
export const attentionViewParams = {
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
  search: "",
  status: "attention",
} as const;

/** The view without one in the URL: the board opens on its Active tab. */
export const defaultListView: DeliveryListView = "ongoing";

const HOUR_MS = 60 * 60_000;

/**
 * The API filters for a list view. Time views compute their window when the
 * request is made, so a view in the URL never goes stale; "today" itself is
 * resolved by the API in the organization's time zone.
 */
export function listViewQuery(
  view: DeliveryListView,
  now: number
): Partial<ListApiQuery> {
  switch (view) {
    case "all": {
      return {};
    }

    case "ongoing":
    case "attention":
    case "snoozed":
    case "unassigned": {
      return { sortBy: "urgency", view };
    }

    case "closeout":
    case "history": {
      return { view };
    }

    case "today": {
      return { sortBy: "nextAppointment", view: "today" };
    }

    case "today_pickups": {
      return {
        nextStopType: "pickup",
        sortBy: "nextAppointment",
        view: "today",
      };
    }

    case "today_drops": {
      return {
        nextStopType: "dropoff",
        sortBy: "nextAppointment",
        view: "today",
      };
    }

    case "on_site": {
      return { nextStopArrived: "true", view: "ongoing" };
    }

    case "arriving": {
      return {
        nextStopArrived: "false",
        nextStopFrom: new Date(now - HOUR_MS).toISOString(),
        nextStopTo: new Date(now + 4 * HOUR_MS).toISOString(),
        sortBy: "nextAppointment",
        view: "ongoing",
      };
    }

    default: {
      return { status: view };
    }
  }
}
