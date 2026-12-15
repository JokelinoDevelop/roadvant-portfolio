import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  carriers,
  customers,
  deliveries,
  deliveryStops,
  organizations,
  rosterDrivers,
} from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";

import {
  attentionConditions,
  attentionFlags,
} from "../delivery/delivery-attention.rules";
import {
  dayRange,
  firstPickupLateral,
  latestRequestLateral,
  nextStopLateral,
  trackingSignalLateral,
} from "../delivery/delivery-list.joins";
import type { DeliveryScheduleQuery } from "./dto/delivery-schedule.dto";

/** A schedule beyond this many loads stops being readable; the earliest win. */
export const MAX_SCHEDULE_LOADS = 500;

const SCHEDULED_STATUSES = [
  "draft",
  "awaiting_driver",
  "active",
  "completed",
] as const;

type Tx = TransactionHost<DrizzleTransactionAdapter>["tx"];

/** The first or last current stop in plan order: its place and window. */
function laneEndLateral(tx: Tx, end: "first" | "last") {
  return tx
    .select({
      city: deliveryStops.city,
      region: deliveryStops.region,
      appointmentStart: deliveryStops.appointmentStart,
      appointmentEnd: deliveryStops.appointmentEnd,
    })
    .from(deliveryStops)
    .where(
      and(
        eq(deliveryStops.deliveryId, deliveries.id),
        isNull(deliveryStops.archivedAt)
      )
    )
    .orderBy(
      end === "first"
        ? asc(deliveryStops.position)
        : desc(deliveryStops.position)
    )
    .limit(1)
    .as(end === "first" ? "first_stop" : "last_stop");
}

/**
 * The loads a schedule of days shows: where each starts and ends in time,
 * who runs it and whether the board calls it late.
 */
@Injectable()
export class DeliveryScheduleRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findTimeZone(organizationId: string) {
    const [organization] = await this.txHost.tx
      .select({ timeZone: organizations.timeZone })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);

    // The column is NOT NULL with a default; a missing row lists nothing anyway.
    return organization?.timeZone ?? "UTC";
  }

  /**
   * The drivers a schedule has a row for: everyone on the roster, and the
   * archived ones among `withLoads`, who still own the loads they ran.
   */
  findDrivers(organizationId: string, withLoads: string[]) {
    return this.txHost.tx
      .select({ id: rosterDrivers.id, name: rosterDrivers.name })
      .from(rosterDrivers)
      .where(
        and(
          eq(rosterDrivers.organizationId, organizationId),
          or(
            isNull(rosterDrivers.archivedAt),
            withLoads.length > 0
              ? inArray(rosterDrivers.id, withLoads)
              : undefined
          )
        )
      )
      .orderBy(asc(sql`lower(${rosterDrivers.name})`), asc(rosterDrivers.id));
  }

  findLoads(
    organizationId: string,
    viewerId: string,
    customerScope: CustomerScope,
    query: DeliveryScheduleQuery,
    timeZone: string
  ) {
    const { tx } = this.txHost;
    const firstStop = laneEndLateral(tx, "first");
    const lastStop = laneEndLateral(tx, "last");
    const nextStop = nextStopLateral(tx);
    const firstPickup = firstPickupLateral(tx);
    const latestRequest = latestRequestLateral(tx);
    const trackingSignal = trackingSignalLateral(tx);

    // The board's own rules, so a bar and its row never disagree.
    const attention = attentionFlags(
      attentionConditions({
        firstPickup,
        latestRequest,
        nextStop,
        trackingSignal,
        viewerId,
      })
    );

    const startAt = sql<Date>`coalesce(${firstStop.appointmentStart}, ${firstStop.appointmentEnd})`;
    const plannedEnd = sql<Date>`coalesce(${lastStop.appointmentEnd}, ${lastStop.appointmentStart}, ${startAt})`;

    // A load out for a driver or on the road keeps its truck until it is
    // closed, however long ago its window ended.
    const endAt = sql<Date>`CASE
      WHEN ${deliveries.status} = 'completed'
        THEN greatest(coalesce(${deliveries.completedAt}, ${plannedEnd}), ${startAt})
      WHEN ${deliveries.status} IN ('awaiting_driver', 'active')
        THEN greatest(${plannedEnd}, now())
      ELSE greatest(${plannedEnd}, ${startAt})
    END`;

    const rangeStart = dayRange(query.from, timeZone).start;
    const rangeEnd = dayRange(query.to, timeZone).end;

    return tx
      .select({
        id: deliveries.id,
        loadNumber: deliveries.loadNumber,
        status: deliveries.status,
        customerId: customers.id,
        customerName: customers.name,
        originCity: firstStop.city,
        originRegion: firstStop.region,
        destinationCity: lastStop.city,
        destinationRegion: lastStop.region,
        startAt: startAt.mapWith(deliveryStops.appointmentStart).as("start_at"),
        endAt: endAt.mapWith(deliveryStops.appointmentStart).as("end_at"),
        rosterDriverId: deliveries.rosterDriverId,
        carrierName: carriers.name,
        requestEmail: latestRequest.email,
        requestState: latestRequest.state,
        requestExpired:
          sql<boolean>`coalesce(${latestRequest.expiresAt} < now(), false)`
            .mapWith(Boolean)
            .as("request_expired"),
        late: attention.late.as("is_late"),
        runningLate: attention.running_late.as("is_running_late"),
      })
      .from(deliveries)
      .innerJoin(
        customers,
        and(
          eq(customers.id, deliveries.customerId),
          eq(customers.organizationId, deliveries.organizationId)
        )
      )
      .leftJoin(
        carriers,
        and(
          eq(carriers.id, deliveries.carrierId),
          eq(carriers.organizationId, deliveries.organizationId)
        )
      )
      .leftJoinLateral(firstStop, sql`true`)
      .leftJoinLateral(lastStop, sql`true`)
      .leftJoinLateral(nextStop, sql`true`)
      .leftJoinLateral(firstPickup, sql`true`)
      .leftJoinLateral(latestRequest, sql`true`)
      .leftJoinLateral(trackingSignal, sql`true`)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          customerInScope(customerScope, deliveries.customerId),
          query.customerId
            ? eq(deliveries.customerId, query.customerId)
            : undefined,
          inArray(deliveries.status, SCHEDULED_STATUSES),
          sql`${startAt} IS NOT NULL`,
          lt(startAt, rangeEnd),
          sql`${endAt} >= ${rangeStart}`
        )
      )
      .orderBy(asc(startAt), asc(deliveries.id))
      .limit(MAX_SCHEDULE_LOADS);
  }
}

export type DeliveryScheduleRow = Awaited<
  ReturnType<DeliveryScheduleRepository["findLoads"]>
>[number];
