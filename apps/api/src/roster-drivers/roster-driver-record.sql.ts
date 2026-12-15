import type { TransactionHost } from "@nestjs-cls/transactional";
import { and, eq, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryStops,
  rosterDrivers,
} from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";

type Tx = TransactionHost<DrizzleTransactionAdapter>["tx"];

/**
 * A lateral subquery of a roster driver's all-time record, joined beside a
 * `roster_drivers` row: the loads they completed and how many of those
 * loads' stops were reached on time or late. The stop rule is the analytics
 * report's: a stop counts once it has an arrival and an appointment end.
 * Only loads of customers the viewer sees count.
 */
export function rosterDriverRecordLateral(tx: Tx, scope: CustomerScope) {
  const measured = sql`${deliveryStops.arrivedAt} is not null and ${deliveryStops.appointmentEnd} is not null`;

  return tx
    .select({
      completedLoads: sql<number>`count(distinct ${deliveries.id})::int`.as(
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
        eq(deliveries.organizationId, rosterDrivers.organizationId),
        eq(deliveries.rosterDriverId, rosterDrivers.id),
        customerInScope(scope, deliveries.customerId),
        // A literal, as in the analytics queries, so a partial index on
        // completed deliveries can serve it.
        sql`${deliveries.status} = 'completed'`
      )
    )
    .as("driver_record");
}

export type RosterDriverRecordLateral = ReturnType<
  typeof rosterDriverRecordLateral
>;

/**
 * The on-time share as a number to order by; null (no measured stop) is left
 * to the caller to place last.
 */
export function onTimeShare({
  onTimeStops,
  lateStops,
}: RosterDriverRecordLateral) {
  return sql<
    number | null
  >`${onTimeStops}::float8 / nullif(${onTimeStops} + ${lateStops}, 0)`;
}
