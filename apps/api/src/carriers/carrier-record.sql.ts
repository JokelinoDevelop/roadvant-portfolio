import type { TransactionHost } from "@nestjs-cls/transactional";
import { and, eq, isNull, ne, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { carriers, deliveries, deliveryStops } from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";

type Tx = TransactionHost<DrizzleTransactionAdapter>["tx"];

/**
 * A lateral subquery of a carrier's all-time record with the organization,
 * joined beside a `carriers` row: the loads it completed, how many of those
 * loads' stops were reached on time or late, and when it last got a load.
 * The stop rule is the analytics report's: a stop counts once it has an
 * arrival and an appointment end. Cancelled loads are left out, as on the
 * carrier's page, and only loads of customers the viewer sees count.
 */
export function carrierRecordLateral(tx: Tx, scope: CustomerScope) {
  const completed = sql`${deliveries.status} = 'completed'`;
  const measured = sql`${completed} and ${deliveryStops.arrivedAt} is not null and ${deliveryStops.appointmentEnd} is not null`;

  return tx
    .select({
      completedLoads:
        sql<number>`(count(distinct ${deliveries.id}) filter (where ${completed}))::int`.as(
          "record_completed_loads"
        ),
      onTimeStops:
        sql<number>`(count(${deliveryStops.id}) filter (where ${measured} and ${deliveryStops.arrivedAt} <= ${deliveryStops.appointmentEnd}))::int`.as(
          "record_on_time_stops"
        ),
      lateStops:
        sql<number>`(count(${deliveryStops.id}) filter (where ${measured} and ${deliveryStops.arrivedAt} > ${deliveryStops.appointmentEnd}))::int`.as(
          "record_late_stops"
        ),
      lastLoadAt: sql<Date | null>`max(${deliveries.createdAt})`
        .mapWith(deliveries.createdAt)
        .as("record_last_load_at"),
    })
    .from(deliveries)
    .leftJoin(
      deliveryStops,
      and(
        eq(deliveryStops.deliveryId, deliveries.id),
        isNull(deliveryStops.archivedAt)
      )
    )
    .where(
      and(
        eq(deliveries.organizationId, carriers.organizationId),
        eq(deliveries.carrierId, carriers.id),
        customerInScope(scope, deliveries.customerId),
        ne(deliveries.status, "cancelled")
      )
    )
    .as("carrier_record");
}

export type CarrierRecordLateral = ReturnType<typeof carrierRecordLateral>;

/**
 * The on-time share as a number to order by; null (no measured stop) is left
 * to the caller to place last.
 */
export function carrierOnTimeShare({
  onTimeStops,
  lateStops,
}: CarrierRecordLateral) {
  return sql<
    number | null
  >`${onTimeStops}::float8 / nullif(${onTimeStops} + ${lateStops}, 0)`;
}
