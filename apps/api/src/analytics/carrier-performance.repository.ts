import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, isNull, ne, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryAccessorials,
  deliveryStops,
} from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import {
  customerInScope,
  deliveryInScope,
} from "@/teams/customer-scope/customer-scope.sql";

import { stopAggregates } from "./analytics.sql";
import type { AnalyticsStopType } from "./analytics.types";

type CarrierScope = {
  organizationId: string;
  carrierId: string;
  /** Only loads of customers the viewer sees count. */
  customerScope: CustomerScope;
};

/**
 * One carrier's all-time record with the organization, aggregated in SQL
 * with the same stop rules as the analytics report.
 */
@Injectable()
export class CarrierPerformanceRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Loads by outcome and the most recent load, cancelled ones excluded. */
  async loadCounts({ organizationId, carrierId, customerScope }: CarrierScope) {
    const [counts] = await this.txHost.tx
      .select({
        total: sql<number>`count(*)::int`,
        completed: sql<number>`(count(*) filter (where ${deliveries.status} = 'completed'))::int`,
        lastLoadAt: sql<Date | null>`max(${deliveries.createdAt})`.mapWith(
          deliveries.createdAt
        ),
      })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.carrierId, carrierId),
          customerInScope(customerScope, deliveries.customerId),
          ne(deliveries.status, "cancelled")
        )
      );

    return counts ?? { total: 0, completed: 0, lastLoadAt: null };
  }

  /** Current stops of the carrier's completed loads, per stop type. */
  stopStats({ organizationId, carrierId, customerScope }: CarrierScope) {
    return this.txHost.tx
      .select({
        type: sql<AnalyticsStopType>`${deliveryStops.type}`,
        ...stopAggregates(deliveryStops),
      })
      .from(deliveryStops)
      .innerJoin(deliveries, eq(deliveries.id, deliveryStops.deliveryId))
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.carrierId, carrierId),
          customerInScope(customerScope, deliveries.customerId),
          sql`${deliveries.status} = 'completed'`,
          isNull(deliveryStops.archivedAt)
        )
      )
      .groupBy(deliveryStops.type);
  }

  /** Detention owed to the carrier that is not waived, per currency. */
  detentionTotals({ organizationId, carrierId, customerScope }: CarrierScope) {
    return this.txHost.tx
      .select({
        currency: deliveryAccessorials.currency,
        count: sql<number>`count(*)::int`,
        amountCents: sql<number>`sum(${deliveryAccessorials.amountCents})::int`,
      })
      .from(deliveryAccessorials)
      .where(
        and(
          eq(deliveryAccessorials.organizationId, organizationId),
          // The carrier the charge is owed to, even if the load changed carrier since.
          eq(deliveryAccessorials.carrierId, carrierId),
          eq(deliveryAccessorials.party, "payable"),
          deliveryInScope(customerScope, deliveryAccessorials.deliveryId),
          ne(deliveryAccessorials.status, "waived")
        )
      )
      .groupBy(deliveryAccessorials.currency);
  }
}
