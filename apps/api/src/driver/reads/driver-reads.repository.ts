import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryStops,
  driverRequests,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  organizations,
  carriers,
} from "@/core/database/schemas";
import { effectiveCutoff } from "@/deliveries/tracking/tracking-history.repository";

import {
  driverVisibility,
  firstPickupDistanceMeters,
} from "./driver-visibility";
import type { DriverPosition, DriverReadView } from "./driver-visibility";

const DRIVER_READ_COLUMNS = {
  request: {
    id: driverRequests.id,
    email: driverRequests.email,
    state: driverRequests.state,
    startedAt: driverRequests.startedAt,
    sentAt: driverRequests.sentAt,
    expiresAt: driverRequests.expiresAt,
    seenAt: driverRequests.seenAt,
  },
  delivery: {
    id: deliveries.id,
    loadNumber: deliveries.loadNumber,
    status: deliveries.status,
    completedAt: deliveries.completedAt,
    rateCents: deliveries.rateCents,
    carrierId: deliveries.carrierId,
    carrierRateCents: deliveries.carrierRateCents,
    driverPayCents: deliveries.driverPayCents,
    truckNumber: deliveries.truckNumber,
    trailerNumber: deliveries.trailerNumber,
    equipmentType: deliveries.equipmentType,
    trailerLengthFt: deliveries.trailerLengthFt,
    weightLb: deliveries.weightLb,
    palletCount: deliveries.palletCount,
    drivingDistanceMeters: deliveries.drivingDistanceMeters,
    drivingDistanceRouteKey: deliveries.drivingDistanceRouteKey,
  },
  brokerName: organizations.name,
  carrierName: carriers.name,
};

/** The load's carrier, when it has one; same organization as the delivery. */
const carrierJoin = and(
  eq(carriers.organizationId, deliveries.organizationId),
  eq(carriers.id, deliveries.carrierId)
);

@Injectable()
export class DriverReadsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * Gives the signed-in driver the loads they were assigned before they had
   * a verified account: accepted, matched to nobody and accepted by nobody,
   * at their email. Only direct assignment creates such requests.
   */
  async claimAssignments(userId: string, verifiedEmail: string) {
    await this.txHost.tx
      .update(driverRequests)
      .set({ matchedUserId: userId })
      .where(
        and(
          eq(driverRequests.state, "accepted"),
          isNull(driverRequests.matchedUserId),
          isNull(driverRequests.acceptedBy),
          eq(sql`lower(${driverRequests.email})`, verifiedEmail.toLowerCase())
        )
      );
  }

  async listForDriver(
    userId: string,
    verifiedEmail: string | null,
    page: number,
    pageSize: number,
    view?: DriverReadView,
    position?: DriverPosition
  ) {
    const visible = driverVisibility(
      userId,
      verifiedEmail,
      new Date(),
      view,
      position
    );

    const pickupDistance = position
      ? firstPickupDistanceMeters(position)
      : sql<null>`null`;

    // Upcoming work leads with the soonest first-stop appointment; deliveries
    // without one follow, most recently accepted first.
    const firstStopAppointment = sql`(
      select ${deliveryStops.appointmentStart} from ${deliveryStops}
      where ${deliveryStops.deliveryId} = ${deliveries.id}
        and ${deliveryStops.archivedAt} is null
      order by ${deliveryStops.position}
      limit 1
    )`;

    const orderByView = {
      requests: desc(driverRequests.createdAt),
      expiring_soon: asc(driverRequests.expiresAt),
      near_me: sql`${pickupDistance} asc nulls last`,
      active: sql`${firstStopAppointment} asc nulls last, ${driverRequests.acceptedAt} desc nulls last`,
      history: sql`coalesce(${deliveries.completedAt}, ${deliveries.cancelledAt}) desc nulls last`,
    };

    const [rows, countRows] = await Promise.all([
      this.txHost.tx
        .select({
          ...DRIVER_READ_COLUMNS,
          pickupDistanceMeters: pickupDistance,
        })
        .from(driverRequests)
        .innerJoin(deliveries, eq(driverRequests.deliveryId, deliveries.id))
        .innerJoin(
          organizations,
          eq(deliveries.organizationId, organizations.id)
        )
        .leftJoin(carriers, carrierJoin)
        .where(visible)
        .orderBy(orderByView[view ?? "requests"], desc(driverRequests.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.txHost.tx
        .select({ total: sql<number>`count(*)`.mapWith(Number) })
        .from(driverRequests)
        .innerJoin(deliveries, eq(driverRequests.deliveryId, deliveries.id))
        .where(visible),
    ]);

    return { rows, total: countRows[0]?.total ?? 0 };
  }

  async findForDriver(
    requestId: string,
    userId: string,
    verifiedEmail: string | null
  ) {
    const [row] = await this.txHost.tx
      .select(DRIVER_READ_COLUMNS)
      .from(driverRequests)
      .innerJoin(deliveries, eq(driverRequests.deliveryId, deliveries.id))
      .innerJoin(organizations, eq(deliveries.organizationId, organizations.id))
      .leftJoin(carriers, carrierJoin)
      .where(
        and(
          eq(driverRequests.id, requestId),
          driverVisibility(userId, verifiedEmail, new Date())
        )
      )
      .limit(1);

    return row ?? null;
  }

  async findLatestTrackingSession(requestId: string) {
    const [session] = await this.txHost.tx
      .select({
        sessionId: deliveryTrackingSessions.id,
        startedAt: deliveryTrackingSessions.serverStartedAt,
        endedAt: deliveryTrackingSessions.endedAt,
        endReason: deliveryTrackingSessions.endReason,
      })
      .from(deliveryTrackingSessions)
      .where(eq(deliveryTrackingSessions.requestId, requestId))
      .orderBy(
        desc(deliveryTrackingSessions.serverStartedAt),
        desc(deliveryTrackingSessions.id)
      )
      .limit(1);

    return session ?? null;
  }

  /** Each listed assignment's latest tracking session, keyed by request. */
  async listLatestTrackingSessions(requestIds: string[]) {
    if (requestIds.length === 0) {
      return [];
    }

    return await this.txHost.tx
      .selectDistinctOn([deliveryTrackingSessions.requestId], {
        requestId: deliveryTrackingSessions.requestId,
        sessionId: deliveryTrackingSessions.id,
        startedAt: deliveryTrackingSessions.serverStartedAt,
        endedAt: deliveryTrackingSessions.endedAt,
        endReason: deliveryTrackingSessions.endReason,
      })
      .from(deliveryTrackingSessions)
      .where(inArray(deliveryTrackingSessions.requestId, requestIds))
      .orderBy(
        deliveryTrackingSessions.requestId,
        desc(deliveryTrackingSessions.serverStartedAt),
        desc(deliveryTrackingSessions.id)
      );
  }

  async listStops(deliveryId: string) {
    return await this.txHost.tx
      .select({
        id: deliveryStops.id,
        position: deliveryStops.position,
        type: deliveryStops.type,
        locationName: deliveryStops.locationName,
        street: deliveryStops.street,
        city: deliveryStops.city,
        region: deliveryStops.region,
        postalCode: deliveryStops.postalCode,
        country: deliveryStops.country,
        timeZone: deliveryStops.timeZone,
        appointmentStart: deliveryStops.appointmentStart,
        appointmentEnd: deliveryStops.appointmentEnd,
        instructions: deliveryStops.instructions,
        latitude: deliveryStops.latitude,
        longitude: deliveryStops.longitude,
        arrivedAt: deliveryStops.arrivedAt,
        departedAt: deliveryStops.departedAt,
        arrivalSource: deliveryStops.arrivalSource,
        departureSource: deliveryStops.departureSource,
      })
      .from(deliveryStops)
      .where(
        and(
          eq(deliveryStops.deliveryId, deliveryId),
          isNull(deliveryStops.archivedAt)
        )
      )
      .orderBy(deliveryStops.position);
  }

  async listRouteStops(deliveryIds: string[]) {
    if (deliveryIds.length === 0) {
      return [];
    }

    return await this.txHost.tx
      .select({
        deliveryId: deliveryStops.deliveryId,
        type: deliveryStops.type,
        city: deliveryStops.city,
        region: deliveryStops.region,
        country: deliveryStops.country,
        locationName: deliveryStops.locationName,
        timeZone: deliveryStops.timeZone,
        appointmentStart: deliveryStops.appointmentStart,
        appointmentEnd: deliveryStops.appointmentEnd,
        arrivedAt: deliveryStops.arrivedAt,
        departedAt: deliveryStops.departedAt,
        latitude: deliveryStops.latitude,
        longitude: deliveryStops.longitude,
      })
      .from(deliveryStops)
      .where(
        and(
          inArray(deliveryStops.deliveryId, deliveryIds),
          isNull(deliveryStops.archivedAt)
        )
      )
      .orderBy(
        deliveryStops.deliveryId,
        deliveryStops.position,
        deliveryStops.id
      );
  }

  /**
   * The driver's most recent accepted points for one assignment, newest first.
   * Scoped by request and driver, so a released or reassigned assignment's
   * history is never mixed in.
   */
  listRecentPath(requestId: string, driverId: string, limit: number) {
    return this.txHost.tx
      .select({
        sessionId: deliveryTrackingPoints.sessionId,
        capturedAt: deliveryTrackingPoints.capturedAt,
        latitude: deliveryTrackingPoints.latitude,
        longitude: deliveryTrackingPoints.longitude,
      })
      .from(deliveryTrackingPoints)
      .innerJoin(
        deliveryTrackingSessions,
        eq(deliveryTrackingSessions.id, deliveryTrackingPoints.sessionId)
      )
      .where(
        and(
          eq(deliveryTrackingSessions.requestId, requestId),
          eq(deliveryTrackingSessions.driverId, driverId),
          sql`${deliveryTrackingPoints.capturedAt} <= ${effectiveCutoff}`
        )
      )
      .orderBy(
        desc(deliveryTrackingPoints.capturedAt),
        desc(deliveryTrackingPoints.id)
      )
      .limit(limit);
  }
}
