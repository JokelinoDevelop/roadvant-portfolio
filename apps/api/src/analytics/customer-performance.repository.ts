import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, isNull, ne, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryAccessorials,
  deliveryStops,
} from "@/core/database/schemas";

import { DELIVERY_RATE_CURRENCY } from "./analytics.constants";
import { createdInRange, stopAggregates } from "./analytics.sql";
import type { AnalyticsRange, AnalyticsStopType } from "./analytics.types";

/** A period read on the organization's calendar; null is all-time. */
export type CustomerPerformancePeriod = {
  range: AnalyticsRange;
  timeZone: string;
} | null;

type CustomerScope = {
  organizationId: string;
  customerId: string;
  period: CustomerPerformancePeriod;
};

/** The customer's loads, narrowed to those created in the period when one is set. */
function customerLoads({ organizationId, customerId, period }: CustomerScope) {
  return and(
    eq(deliveries.organizationId, organizationId),
    eq(deliveries.customerId, customerId),
    period ? createdInRange(period.range, period.timeZone) : undefined
  );
}

/**
 * One customer's record with the organization, aggregated in SQL with the
 * same stop rules as the analytics report. A period selects the loads created
 * in it, and every figure describes that same set of loads.
 */
@Injectable()
export class CustomerPerformanceRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Loads by outcome and the most recent load, cancelled ones excluded. */
  async loadCounts(scope: CustomerScope) {
    const [counts] = await this.txHost.tx
      .select({
        total: sql<number>`count(*)::int`,
        completed: sql<number>`(count(*) filter (where ${deliveries.status} = 'completed'))::int`,
        lastLoadAt: sql<Date | null>`max(${deliveries.createdAt})`.mapWith(
          deliveries.createdAt
        ),
      })
      .from(deliveries)
      .where(and(customerLoads(scope), ne(deliveries.status, "cancelled")));

    return counts ?? { total: 0, completed: 0, lastLoadAt: null };
  }

  /**
   * The customer's rates on its completed loads, as revenue the analytics
   * report counts. Unrated loads add nothing; none at all is no entry.
   */
  async revenueTotals(scope: CustomerScope) {
    const [revenue] = await this.txHost.tx
      .select({
        loads: sql<number>`count(${deliveries.rateCents})::int`,
        // bigint: a sum of rates can exceed a 32-bit cents total.
        amountCents:
          sql<number>`coalesce(sum(${deliveries.rateCents}), 0)::bigint`.mapWith(
            Number
          ),
      })
      .from(deliveries)
      .where(
        and(customerLoads(scope), sql`${deliveries.status} = 'completed'`)
      );

    return revenue && revenue.loads > 0
      ? [{ currency: DELIVERY_RATE_CURRENCY, ...revenue }]
      : [];
  }

  /** Current stops of the customer's completed loads, per stop type. */
  stopStats(scope: CustomerScope) {
    return this.txHost.tx
      .select({
        type: sql<AnalyticsStopType>`${deliveryStops.type}`,
        ...stopAggregates(deliveryStops),
      })
      .from(deliveryStops)
      .innerJoin(deliveries, eq(deliveries.id, deliveryStops.deliveryId))
      .where(
        and(
          customerLoads(scope),
          sql`${deliveries.status} = 'completed'`,
          isNull(deliveryStops.archivedAt)
        )
      )
      .groupBy(deliveryStops.type);
  }

  /** Detention charged to the customer that is not waived, per currency. */
  detentionTotals(scope: CustomerScope) {
    return this.txHost.tx
      .select({
        currency: deliveryAccessorials.currency,
        count: sql<number>`count(*)::int`,
        // bigint: a sum of detention charges can exceed a 32-bit cents total.
        amountCents:
          sql<number>`sum(${deliveryAccessorials.amountCents})::bigint`.mapWith(
            Number
          ),
      })
      .from(deliveryAccessorials)
      .innerJoin(
        deliveries,
        and(
          eq(deliveries.id, deliveryAccessorials.deliveryId),
          eq(deliveries.organizationId, deliveryAccessorials.organizationId)
        )
      )
      .where(
        and(
          eq(deliveryAccessorials.organizationId, scope.organizationId),
          customerLoads(scope),
          eq(deliveryAccessorials.kind, "detention"),
          eq(deliveryAccessorials.party, "receivable"),
          ne(deliveryAccessorials.status, "waived"),
          // Cancelled loads are excluded from the loads count beside this.
          ne(deliveries.status, "cancelled")
        )
      )
      .groupBy(deliveryAccessorials.currency);
  }
}
