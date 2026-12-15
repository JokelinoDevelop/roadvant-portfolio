import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, isNull, ne, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { deliveries, deliveryStops } from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";

import { stopAggregates } from "./analytics.sql";
import type { AnalyticsStopType } from "./analytics.types";

type RosterDriverScope = {
  organizationId: string;
  rosterDriverId: string;
  /** Only loads of customers the viewer sees count. */
  customerScope: CustomerScope;
};

/**
 * One roster driver's all-time record with the organization, aggregated in
 * SQL with the same stop rules as the analytics report.
 */
@Injectable()
export class RosterDriverPerformanceRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Loads by outcome, how many are recent and the latest, cancelled ones excluded. */
  async loadCounts({
    organizationId,
    rosterDriverId,
    customerScope,
  }: RosterDriverScope) {
    const [counts] = await this.txHost.tx
      .select({
        total: sql<number>`count(*)::int`,
        completed: sql<number>`(count(*) filter (where ${deliveries.status} = 'completed'))::int`,
        last30Days: sql<number>`(count(*) filter (where ${deliveries.createdAt} >= now() - interval '30 days'))::int`,
        lastLoadAt: sql<Date | null>`max(${deliveries.createdAt})`.mapWith(
          deliveries.createdAt
        ),
      })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.rosterDriverId, rosterDriverId),
          customerInScope(customerScope, deliveries.customerId),
          ne(deliveries.status, "cancelled")
        )
      );

    return (
      counts ?? { total: 0, completed: 0, last30Days: 0, lastLoadAt: null }
    );
  }

  /** Current stops of the driver's completed loads, per stop type. */
  stopStats({
    organizationId,
    rosterDriverId,
    customerScope,
  }: RosterDriverScope) {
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
          eq(deliveries.rosterDriverId, rosterDriverId),
          customerInScope(customerScope, deliveries.customerId),
          sql`${deliveries.status} = 'completed'`,
          isNull(deliveryStops.archivedAt)
        )
      )
      .groupBy(deliveryStops.type);
  }
}
