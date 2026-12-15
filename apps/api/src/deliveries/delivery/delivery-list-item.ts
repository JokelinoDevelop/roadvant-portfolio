import type { Delivery } from "@/core/database/schemas";

import { offRouteMinutes } from "../geofencing/off-route";
import {
  stationaryPeriodOf,
  stoppedEnRoute,
} from "../geofencing/stopped-en-route";
import { loadCostCents, marginCents } from "./carrier-pay";
import { toAttentionReasons } from "./delivery-attention.rules";
import { toNextStopEta } from "./delivery-eta";
import type { DeliveryListRowsRepository } from "./delivery-list-rows.repository";

/** One delivery as the list query selects it, with its attention and route facts. */
type DeliveryListRow = Parameters<typeof toAttentionReasons>[0] & {
  delivery: Delivery;
  customer: { id: string; name: string; archivedAt: Date | null };
  carrier: {
    id: string;
    name: string;
    mcNumber: string | null;
    status: "active" | "blocked";
    archivedAt: Date | null;
  } | null;
  rosterDriver: { id: string; name: string; archivedAt: Date | null } | null;
  nextStopStart: Date | null;
  etaBasedOnAt: Date | null;
  progressMayBeStale: boolean;
  remainingDistanceMeters: number | null;
  routeOffSince: Date | null;
  stationarySince: Date | null;
  stationaryLatitude: number | null;
  stationaryLongitude: number | null;
  stationaryPointAt: Date | null;
};

/** The row's stops, request, driver and latest location, read per page. */
type DeliveryRowDetails = ReturnType<
  Awaited<ReturnType<DeliveryListRowsRepository["describe"]>>
>;

/**
 * A list item: the row's own fields and attention reasons, its details, and
 * the next stop's route (distance, ETA, stale-progress hint) on its tracking.
 */
export function toDeliveryListItem(
  row: DeliveryListRow,
  { tracking, ...details }: DeliveryRowDetails,
  now: number
) {
  return {
    id: row.delivery.id,
    loadNumber: row.delivery.loadNumber,
    customer: row.customer,
    carrier: row.carrier,
    rosterDriver: row.rosterDriver,
    rateCents: row.delivery.rateCents,
    carrierRateCents: row.delivery.carrierRateCents,
    driverPayCents: row.delivery.driverPayCents,
    marginCents: marginCents(
      row.delivery.rateCents,
      loadCostCents(row.delivery)
    ),
    truckNumber: row.delivery.truckNumber,
    trailerNumber: row.delivery.trailerNumber,
    status: row.delivery.status,
    updatedAt: row.delivery.updatedAt,
    attentionReasons: toAttentionReasons(row, now),
    attentionSnoozedUntil: activeSnooze(
      row.delivery.attentionSnoozedUntil,
      now
    ),
    ...details,
    tracking: tracking && {
      ...tracking,
      remainingDistanceMeters: row.remainingDistanceMeters,
      eta: toNextStopEta(row.etaAt, row.etaBasedOnAt, {
        appointmentStart: row.nextStopStart,
        appointmentEnd: row.nextStopEnd,
      }),
      progressMayBeStale: row.progressMayBeStale,
      offRouteMinutes: offRouteMinutes(row.routeOffSince, row.lastSignalAt),
      stoppedEnRoute: stoppedEnRoute(stationaryPeriodOf(row), now),
    },
  };
}

/** A snooze still running; one whose time has passed reads as none. */
function activeSnooze(until: Date | null, now: number) {
  return until && until.getTime() > now ? until : null;
}
