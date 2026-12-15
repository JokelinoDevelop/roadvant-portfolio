import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, desc, eq, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { deliveryActivityEvents, users } from "@/core/database/schemas";

import type { DeliveryActivity } from "./dto/activity.dto";

/**
 * Events that reveal what the carrier is paid: carrier rate changes and
 * payable (carrier) accessorial charges. Receivable charges stay visible.
 */
const withoutCarrierPay = sql`not (
  ${deliveryActivityEvents.details}->>'kind' = 'carrier_rate'
  or (
    ${deliveryActivityEvents.details}->>'kind' = 'accessorial'
    and ${deliveryActivityEvents.details}->>'party' = 'payable'
  )
)`;

@Injectable()
export class ActivityRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async list(
    deliveryId: string,
    page: number,
    pageSize: number,
    includeCarrierPay: boolean
  ) {
    const filter = and(
      eq(deliveryActivityEvents.deliveryId, deliveryId),
      includeCarrierPay ? undefined : withoutCarrierPay
    );

    const [rows, [count]] = await Promise.all([
      this.txHost.tx
        .select({
          id: deliveryActivityEvents.id,
          occurredAt: deliveryActivityEvents.occurredAt,
          actorId: deliveryActivityEvents.actorId,
          actorName: users.name,
          details: deliveryActivityEvents.details,
        })
        .from(deliveryActivityEvents)
        .leftJoin(users, eq(users.id, deliveryActivityEvents.actorId))
        .where(filter)
        .orderBy(
          desc(deliveryActivityEvents.occurredAt),
          desc(deliveryActivityEvents.id)
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize),

      this.txHost.tx
        .select({ total: sql<number>`count(*)`.mapWith(Number) })
        .from(deliveryActivityEvents)
        .where(filter),
    ]);

    const events: DeliveryActivity[] = rows.map(
      ({ id, occurredAt, actorId, actorName, details }) => ({
        id,
        occurredAt,
        actorId,
        actorName,
        ...details,
      })
    );

    const totalEvents = count?.total ?? 0;

    return {
      events,
      total: totalEvents,
    };
  }
}
