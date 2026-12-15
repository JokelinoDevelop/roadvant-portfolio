import type { SQL } from "drizzle-orm";
import {
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  sql,
} from "drizzle-orm";

import type { Delivery } from "@/core/database/schemas";
import { deliveries } from "@/core/database/schemas";

import type { attentionConditions } from "./delivery-attention.rules";
import {
  needsAttention,
  needsCloseOut,
  snoozedAttention,
  urgencyOrder,
} from "./delivery-attention.rules";
import type {
  FirstPickup,
  NextStop,
  TrackingSignal,
} from "./delivery-list.joins";
import { dayRange, todayRange } from "./delivery-list.joins";
import type {
  DeliveryListFilters,
  DeliveryListQuery,
} from "./dto/delivery-list.dto";

type AttentionConditions = ReturnType<typeof attentionConditions>;

/**
 * Loads still in hand. A load nobody was asked to drive yet (`draft`) is one
 * of them: the board shows it as unassigned, never as a draft.
 */
export const OPEN_STATUSES: Delivery["status"][] = [
  "draft",
  "awaiting_driver",
  "active",
];

/** Open loads without a driver who accepted: unassigned, or still asked. */
const UNASSIGNED_STATUSES: Delivery["status"][] = ["draft", "awaiting_driver"];

/** The view's status scope and next-stop filters (attention is separate). */
export function viewFilters(
  query: DeliveryListFilters,
  nextStop: NextStop,
  timeZone: string
): (SQL | undefined)[] {
  const filters: (SQL | undefined)[] = [
    query.status ? eq(deliveries.status, query.status) : undefined,
    query.nextStopType ? eq(nextStop.type, query.nextStopType) : undefined,
    query.nextStopFrom
      ? gte(nextStop.appointmentStart, new Date(query.nextStopFrom))
      : undefined,
    query.nextStopTo
      ? lt(nextStop.appointmentStart, new Date(query.nextStopTo))
      : undefined,
  ];

  if (query.nextStopDay) {
    const { start, end } = dayRange(query.nextStopDay, timeZone);

    filters.push(
      gte(nextStop.appointmentStart, start),
      lt(nextStop.appointmentStart, end)
    );
  }

  if (query.nextStopArrived !== undefined) {
    filters.push(
      query.nextStopArrived
        ? isNotNull(nextStop.arrivedAt)
        : isNull(nextStop.arrivedAt)
    );
  }

  // The attention, close-out and snoozed views have no status scope of their
  // own: each rule carries one (see `attentionFilter`).
  if (query.view === "ongoing") {
    filters.push(inArray(deliveries.status, OPEN_STATUSES));
  } else if (query.view === "unassigned") {
    filters.push(inArray(deliveries.status, UNASSIGNED_STATUSES));
  } else if (query.view === "history") {
    filters.push(inArray(deliveries.status, ["completed", "cancelled"]));
  } else if (query.view === "today") {
    const { start, end } = todayRange(timeZone);

    filters.push(
      inArray(deliveries.status, OPEN_STATUSES),
      gte(nextStop.appointmentStart, start),
      lt(nextStop.appointmentStart, end)
    );
  }

  return filters;
}

/** The rule-based views' filter: which rules select the view's loads. */
export function attentionFilter(
  view: DeliveryListFilters["view"],
  attention: AttentionConditions
) {
  if (view === "attention") {
    return needsAttention(attention);
  }

  if (view === "closeout") {
    return needsCloseOut(attention);
  }

  return view === "snoozed" ? snoozedAttention(attention) : undefined;
}

type OrderJoins = {
  nextStop: NextStop;
  firstPickup: FirstPickup;
  trackingSignal: TrackingSignal;
};

/** The list's order: the chosen sort, with the delivery id as tie-break. */
export function listOrder(
  query: DeliveryListQuery,
  joins: OrderJoins,
  attention: AttentionConditions
) {
  if (query.sortBy === "urgency") {
    return [...urgencyOrder(attention, joins), asc(deliveries.id)];
  }

  return sortOrder(query, joins.nextStop);
}

function sortOrder(query: DeliveryListQuery, nextStop: NextStop) {
  if (query.sortBy === "nextAppointment") {
    // Unscheduled next stops trail in either direction: there is nothing to rank.
    const direction = query.sort === "desc" ? sql`DESC` : sql`ASC`;

    return [
      sql`${nextStop.appointmentStart} ${direction} NULLS LAST`,
      asc(deliveries.id),
    ];
  }

  return [
    query.sort === "desc"
      ? desc(deliveries.updatedAt)
      : asc(deliveries.updatedAt),
    asc(deliveries.id),
  ];
}

export function countWhere(condition: SQL | undefined) {
  return sql<number>`count(*) filter (where ${condition})`.mapWith(Number);
}
