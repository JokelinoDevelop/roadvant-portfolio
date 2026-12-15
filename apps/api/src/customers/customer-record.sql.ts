import type { TransactionHost } from "@nestjs-cls/transactional";
import { and, eq, isNull, ne, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { customers, deliveries, deliveryStops } from "@/core/database/schemas";

type Tx = TransactionHost<DrizzleTransactionAdapter>["tx"];

/**
 * A lateral subquery of a customer's all-time record, joined beside a
 * `customers` row: its loads, how many are still open, how many of its
 * completed loads' stops were reached on time or late, and when it last
 * booked one. The stop rule is the analytics report's: a stop counts once it
 * has an arrival and an appointment end. Cancelled loads are left out, as on
 * the customer's page.
 */
export function customerRecordLateral(tx: Tx) {
  const completed = sql`${deliveries.status} = 'completed'`;
  const measured = sql`${completed} and ${deliveryStops.arrivedAt} is not null and ${deliveryStops.appointmentEnd} is not null`;

  return tx
    .select({
      loadCount: sql<number>`count(distinct ${deliveries.id})::int`.as(
        "record_load_count"
      ),
      openLoads:
        sql<number>`(count(distinct ${deliveries.id}) filter (where not (${completed})))::int`.as(
          "record_open_loads"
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
        eq(deliveries.organizationId, customers.organizationId),
        eq(deliveries.customerId, customers.id),
        ne(deliveries.status, "cancelled")
      )
    )
    .as("customer_record");
}

export type CustomerRecordLateral = ReturnType<typeof customerRecordLateral>;

/**
 * The on-time share as a number to order by; null (no measured stop) is left
 * to the caller to place last.
 */
export function customerOnTimeShare({
  onTimeStops,
  lateStops,
}: CustomerRecordLateral) {
  return sql<
    number | null
  >`${onTimeStops}::float8 / nullif(${onTimeStops} + ${lateStops}, 0)`;
}
