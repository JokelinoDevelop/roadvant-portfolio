import type { DeliveryListPage } from "../deliveries.types";
import type { ResolvedDeliveryListSearch } from "../shared/delivery-list-search";
import type { DeliveryListView } from "../shared/delivery-list-views";

/**
 * The board's tabs, in reading order: the work in hand first, then what
 * still has no driver, what is delivered but not closed out, and what is
 * over. Each is a list view, and each count is the number of loads the tab
 * lists. A load still being planned is an ordinary load without a driver, so
 * it has no tab of its own.
 */
export const boardTabs = [
  "ongoing",
  "attention",
  "today",
  "on_site",
  "unassigned",
  "closeout",
  "history",
] as const satisfies readonly DeliveryListView[];

export type BoardTab = (typeof boardTabs)[number];

export const boardTabLabels: Record<BoardTab, string> = {
  attention: "Needs attention",
  closeout: "To close out",
  history: "History",
  on_site: "On site",
  ongoing: "Active",
  today: "Today",
  unassigned: "Needs a driver",
};

/**
 * The tabs the map layout offers: loads a truck can be on. A load without a
 * driver and a closed load have no truck to show.
 */
export const mapBoardTabs = [
  "ongoing",
  "attention",
  "today",
  "on_site",
] as const satisfies readonly BoardTab[];

/**
 * The tab a view sits under: a tab's own view, or the tab a filter narrows
 * (pickups today under Today, completed under History). Every load at once
 * (`all`, only reachable by URL) has no tab.
 */
export function boardTabOf(view: DeliveryListView): BoardTab | null {
  switch (view) {
    case "today_pickups":
    case "today_drops": {
      return "today";
    }

    case "active":
    case "arriving": {
      return "ongoing";
    }

    // The loads set aside are a side of Needs attention, not a tab.
    case "snoozed": {
      return "attention";
    }

    // Old links to the two statuses a load without a driver can be in.
    case "draft":
    case "awaiting_driver": {
      return "unassigned";
    }

    case "completed":
    case "cancelled": {
      return "history";
    }

    case "all": {
      return null;
    }

    default: {
      return view;
    }
  }
}

/** The view the map layout shows for a list view: its tab, or Active. */
export function mapBoardView(view: DeliveryListView): DeliveryListView {
  const tab = boardTabOf(view);

  return mapBoardTabs.some((mapTab) => mapTab === tab) ? view : "ongoing";
}

type BoardTabCountOptions = {
  /** The list's URL state. */
  search: Pick<
    ResolvedDeliveryListSearch,
    "status" | "search" | "carrierId" | "customerId" | "rosterDriverId" | "day"
  >;
  /** The list's meta, from any page; undefined while it loads. */
  meta: DeliveryListPage["meta"] | undefined;
};

/**
 * The number a tab shows: how many loads it lists. The open tab shows its
 * own total. The API's status counts follow the search, customer, carrier
 * and driver, but today's counts follow only the day, and none follows a
 * chosen day; a tab whose count would not match its rows shows no number.
 */
export function boardTabCount(
  tab: BoardTab,
  { search, meta }: BoardTabCountOptions
): number | undefined {
  if (!meta) {
    return undefined;
  }

  if (tab === search.status) {
    return meta.total;
  }

  if (search.day !== undefined) {
    return undefined;
  }

  const narrowed =
    search.search.length > 0 ||
    search.carrierId !== undefined ||
    search.customerId !== undefined ||
    search.rosterDriverId !== undefined;

  if (narrowed && (tab === "today" || tab === "on_site")) {
    return undefined;
  }

  return boardTabCounts(meta)[tab];
}

/** How many loads each tab lists, from the counts every list page carries. */
function boardTabCounts(
  meta: DeliveryListPage["meta"]
): Record<BoardTab, number> {
  const { statusCounts, today } = meta;
  const count = (status: string) => statusCounts[status] ?? 0;

  const unassigned = count("draft") + count("awaiting_driver");

  return {
    attention: meta.attentionCount,
    closeout: meta.closeOutCount,
    history: count("completed") + count("cancelled"),
    on_site: today.onSite,
    ongoing: count("active") + unassigned,
    today: today.pickups + today.drops,
    unassigned,
  };
}

/**
 * The tabs a chosen day can narrow: open loads by their status. Today and
 * On site are about now, and a closed load has no next stop.
 */
export function tabTakesDay(tab: BoardTab | null) {
  return tab === "ongoing" || tab === "attention" || tab === "unassigned";
}
