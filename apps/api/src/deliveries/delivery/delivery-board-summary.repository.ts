import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import type { AnyColumn, SQL } from "drizzle-orm";
import {
  and,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryStops,
  organizations,
} from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";

import { attentionConditions } from "./delivery-attention.rules";
import { countWhere, OPEN_STATUSES } from "./delivery-list.filters";
import {
  firstPickupLateral,
  latestRequestLateral,
  nextStopLateral,
  todayRange,
  trackingSignalLateral,
} from "./delivery-list.joins";
import type { DeliveryBoardSummaryResponseInput } from "./dto/delivery-board-summary.dto";

/** Loads whose stops count toward today's work: every one not cancelled. */
const SCHEDULED_STATUSES = [...OPEN_STATUSES, "completed"] as const;

/**
 * The dispatch board's headline figures in two queries: one over the loads
 * (stages, on site, late, at risk, delivered today) and one over today's
 * stops. Late and at risk reuse the Needs attention rules, so the board and
 * the attention view never disagree.
 */
@Injectable()
export class DeliveryBoardSummaryRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async summary(
    organizationId: string,
    viewerId: string,
    customerScope: CustomerScope
  ): Promise<DeliveryBoardSummaryResponseInput> {
    const timeZone = await this.findTimeZone(organizationId);
    const today = todayRange(timeZone);

    const [loads, stops] = await Promise.all([
      this.loadCounts(organizationId, viewerId, customerScope, today),
      this.todayStopCounts(organizationId, customerScope, today),
    ]);

    return {
      atRisk: loads.atRisk,
      deliveredToday: loads.deliveredToday,
      dropsToday: { done: stops.dropsDone, scheduled: stops.dropsScheduled },
      late: { count: loads.late, longestMinutes: loads.lateLongestMinutes },
      onSite: {
        count: loads.onSite,
        longestMinutes: loads.onSiteLongestMinutes,
      },
      pickupsToday: {
        done: stops.pickupsDone,
        scheduled: stops.pickupsScheduled,
      },
      stages: {
        atPickup: loads.atPickup,
        booked: loads.booked,
        dispatched: loads.dispatched,
        inTransit: loads.inTransit,
      },
    };
  }

  private async loadCounts(
    organizationId: string,
    viewerId: string,
    customerScope: CustomerScope,
    today: { start: SQL; end: SQL }
  ) {
    const { tx } = this.txHost;
    const nextStop = nextStopLateral(tx);
    const firstPickup = firstPickupLateral(tx);
    const latestRequest = latestRequestLateral(tx);
    const trackingSignal = trackingSignalLateral(tx);

    const attention = attentionConditions({
      firstPickup,
      latestRequest,
      nextStop,
      trackingSignal,
      viewerId,
    });

    const active = eq(deliveries.status, "active");
    const onSite = and(active, isNotNull(nextStop.arrivedAt));

    // Coalesced: with no next stop the comparison is null, and NOT null would
    // drop the load from dispatched and in transit alike.
    const atPickup = sql`coalesce(${and(
      active,
      eq(nextStop.type, "pickup"),
      isNotNull(nextStop.arrivedAt)
    )}, false)`;

    const anyStopDeparted = sql`EXISTS (
      SELECT 1 FROM ${deliveryStops} s
      WHERE s.delivery_id = ${deliveries.id}
        AND s.archived_at IS NULL
        AND s.departed_at IS NOT NULL
    )`;

    const completedToday = and(
      eq(deliveries.status, "completed"),
      gte(deliveries.completedAt, today.start),
      lt(deliveries.completedAt, today.end)
    );

    const [counts] = await tx
      .select({
        // No driver has accepted yet, asked or not.
        booked: countWhere(
          inArray(deliveries.status, ["draft", "awaiting_driver"])
        ),
        atPickup: countWhere(atPickup),
        dispatched: countWhere(
          and(active, sql`NOT ${atPickup}`, sql`NOT ${anyStopDeparted}`)
        ),
        inTransit: countWhere(
          and(active, sql`NOT ${atPickup}`, anyStopDeparted)
        ),
        onSite: countWhere(onSite),
        onSiteLongestMinutes: minutesSinceOldest(onSite, nextStop.arrivedAt),
        late: countWhere(attention.late),
        lateLongestMinutes: minutesSinceOldest(
          attention.late,
          nextStop.appointmentEnd
        ),
        atRisk: countWhere(or(attention.running_late, attention.no_driver)),
        deliveredToday: countWhere(completedToday),
      })
      .from(deliveries)
      .leftJoinLateral(nextStop, sql`true`)
      .leftJoinLateral(firstPickup, sql`true`)
      .leftJoinLateral(latestRequest, sql`true`)
      .leftJoinLateral(trackingSignal, sql`true`)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          customerInScope(customerScope, deliveries.customerId),
          or(inArray(deliveries.status, OPEN_STATUSES), completedToday)
        )
      );

    if (!counts) {
      throw new Error("The board summary query returned no row");
    }

    return counts;
  }

  private async todayStopCounts(
    organizationId: string,
    customerScope: CustomerScope,
    today: { start: SQL; end: SQL }
  ) {
    const isPickup = eq(deliveryStops.type, "pickup");
    const isDrop = eq(deliveryStops.type, "dropoff");
    const departed = isNotNull(deliveryStops.departedAt);

    const [counts] = await this.txHost.tx
      .select({
        pickupsScheduled: countWhere(isPickup),
        pickupsDone: countWhere(and(isPickup, departed)),
        dropsScheduled: countWhere(isDrop),
        dropsDone: countWhere(and(isDrop, departed)),
      })
      .from(deliveryStops)
      .innerJoin(deliveries, eq(deliveries.id, deliveryStops.deliveryId))
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          customerInScope(customerScope, deliveries.customerId),
          inArray(deliveries.status, SCHEDULED_STATUSES),
          isNull(deliveryStops.archivedAt),
          gte(deliveryStops.appointmentStart, today.start),
          lt(deliveryStops.appointmentStart, today.end)
        )
      );

    if (!counts) {
      throw new Error("The board stop count query returned no row");
    }

    return counts;
  }

  private async findTimeZone(organizationId: string) {
    const [organization] = await this.txHost.tx
      .select({ timeZone: organizations.timeZone })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);

    // The column is NOT NULL with a default; a missing row counts nothing anyway.
    return organization?.timeZone ?? "UTC";
  }
}

/** Whole minutes since the earliest `instant` among rows matching `condition`. */
function minutesSinceOldest(condition: SQL | undefined, instant: AnyColumn) {
  // Drizzle skips the decoder for null, so an empty set stays null.
  return sql<
    number | null
  >`floor(extract(epoch from now() - min(${instant}) filter (where ${condition})) / 60)::int`.mapWith(
    Number
  );
}
