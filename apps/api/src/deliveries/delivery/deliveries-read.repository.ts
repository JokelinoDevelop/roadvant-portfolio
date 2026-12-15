import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import type {
  Delivery,
  DeliveryStop,
  DriverRequest,
} from "@/core/database/schemas";
import {
  carrierDrivers,
  carriers,
  rosterDrivers,
  customers,
  deliveries,
  deliveryCustomerNotices,
  deliveryStops,
  driverRequests,
  deliveryTrackingSessions,
  requestEmailDispatches,
  users,
} from "@/core/database/schemas";
import { placeColumnsWithArrivalArea } from "@/geofences/arrival-area.sql";

import { DriverRequestState } from "../delivery.enums";
import { offRouteMinutes } from "../geofencing/off-route";
import {
  stationaryPeriodOf,
  stoppedEnRoute,
} from "../geofencing/stopped-en-route";
import { toNextStopEta } from "./delivery-eta";
import {
  currentRouteOffSince,
  etaBasedOnAt,
  progressMayBeStale,
  projectedEtaAt,
  routedDistanceMeters,
  routedDurationSeconds,
} from "./delivery-eta.sql";

@Injectable()
export class DeliveriesReadRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findById(organizationId: string, id: string) {
    const [delivery] = await this.txHost.tx
      .select()
      .from(deliveries)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, id)
        )
      )
      .limit(1);

    return delivery ?? null;
  }

  async findDetail(organizationId: string, id: string) {
    const [row] = await this.txHost.tx
      .select({
        delivery: deliveries,
        customer: {
          id: customers.id,
          name: customers.name,

          archivedAt: customers.archivedAt,
        },
        carrier: {
          id: carriers.id,
          name: carriers.name,
          mcNumber: carriers.mcNumber,
          status: carriers.status,
          archivedAt: carriers.archivedAt,
        },
        rosterDriver: {
          id: rosterDrivers.id,
          name: rosterDrivers.name,
          archivedAt: rosterDrivers.archivedAt,
        },
        createdBy: { id: users.id, name: users.name },
      })
      .from(deliveries)
      .innerJoin(
        customers,
        and(
          eq(customers.organizationId, deliveries.organizationId),
          eq(customers.id, deliveries.customerId)
        )
      )
      .leftJoin(
        carriers,
        and(
          eq(carriers.organizationId, deliveries.organizationId),
          eq(carriers.id, deliveries.carrierId)
        )
      )
      .leftJoin(
        rosterDrivers,
        and(
          eq(rosterDrivers.organizationId, deliveries.organizationId),
          eq(rosterDrivers.id, deliveries.rosterDriverId)
        )
      )
      .leftJoin(users, eq(users.id, deliveries.createdBy))
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, id)
        )
      )
      .limit(1);

    const delivery = row?.delivery;

    if (!delivery) {
      return null;
    }

    const stops = await this.txHost.tx
      .select(placeColumnsWithArrivalArea(deliveryStops))
      .from(deliveryStops)
      .where(
        and(eq(deliveryStops.deliveryId, id), isNull(deliveryStops.archivedAt))
      )
      .orderBy(asc(deliveryStops.position));

    const [request] = await this.txHost.tx
      .select()
      .from(driverRequests)
      .where(
        and(
          eq(driverRequests.deliveryId, id),
          inArray(driverRequests.state, [
            DriverRequestState.Pending,
            DriverRequestState.Accepted,
          ])
        )
      )
      .orderBy(desc(driverRequests.createdAt))
      .limit(1);

    const [dispatch] = request
      ? await this.txHost.tx
          .select({ status: requestEmailDispatches.status })
          .from(requestEmailDispatches)
          .where(eq(requestEmailDispatches.requestId, request.id))
          .orderBy(desc(requestEmailDispatches.createdAt))
          .limit(1)
      : [];

    const tracking = await this.findTracking(
      id,
      stops.find((stop) => !stop.departedAt)
    );

    const driver = request
      ? await this.findRequestDriver(organizationId, request, delivery)
      : null;

    const [lastCustomerNotice] = await this.txHost.tx
      .select({
        sentAt: deliveryCustomerNotices.sentAt,
        stopId: deliveryCustomerNotices.stopId,
        etaAt: deliveryCustomerNotices.etaAt,
        recipients: deliveryCustomerNotices.recipients,
      })
      .from(deliveryCustomerNotices)
      .where(eq(deliveryCustomerNotices.deliveryId, id))
      .orderBy(desc(deliveryCustomerNotices.sentAt))
      .limit(1);

    return {
      delivery,
      createdBy: row.createdBy,
      lastCustomerNotice: lastCustomerNotice ?? null,
      customer: row.customer,
      carrier: row.carrier,
      rosterDriver: row.rosterDriver,
      stops,
      ...tracking,
      request:
        request && driver
          ? { ...request, ...driver, emailStatus: dispatch?.status ?? null }
          : null,
    };
  }

  /**
   * Who a request is with, as the load's page shows them: the account of the
   * driver who accepted or was assigned directly, with the number saved for
   * them on the roster or their carrier when the account has none.
   */
  private async findRequestDriver(
    organizationId: string,
    request: Pick<
      DriverRequest,
      "state" | "acceptedBy" | "matchedUserId" | "email"
    >,
    delivery: Pick<Delivery, "carrierId">
  ) {
    const userId =
      request.state === DriverRequestState.Accepted
        ? (request.acceptedBy ?? request.matchedUserId)
        : null;

    const account = userId ? await this.findDriverContact(userId) : null;

    const phone =
      account?.phone ||
      (await this.findSavedDriverPhone(
        organizationId,
        request.email,
        delivery.carrierId
      ));

    return {
      driverImage: account?.image ?? null,
      driverName: account?.name ?? null,
      driverPhone: phone,
    };
  }

  /**
   * The open tracking session's route to the next stop (distance and ETA)
   * and the stale-progress hint, each only while it describes the current
   * next stop from a recent point; otherwise hidden rather than shown stale.
   */
  private async findTracking(
    deliveryId: string,
    nextStop:
      | Pick<
          DeliveryStop,
          | "id"
          | "arrivedAt"
          | "latitude"
          | "longitude"
          | "appointmentStart"
          | "appointmentEnd"
        >
      | undefined
  ) {
    const nextStopColumns = {
      id: sql`${nextStop?.id ?? null}::uuid`,
      arrivedAt: sql`${nextStop?.arrivedAt ?? null}::timestamptz`,
      latitude: sql`${nextStop?.latitude ?? null}::double precision`,
      longitude: sql`${nextStop?.longitude ?? null}::double precision`,
    };

    const [session] = await this.txHost.tx
      .select({
        remainingDistanceMeters: routedDistanceMeters(
          deliveryTrackingSessions,
          nextStopColumns
        ),
        remainingDurationSeconds: routedDurationSeconds(
          deliveryTrackingSessions,
          nextStopColumns
        ),
        etaAt: projectedEtaAt(deliveryTrackingSessions, nextStopColumns),
        etaBasedOnAt: etaBasedOnAt(deliveryTrackingSessions, nextStopColumns),
        progressMayBeStale: progressMayBeStale(
          deliveryTrackingSessions,
          nextStopColumns
        ),
        routeOffSince: currentRouteOffSince(
          deliveryTrackingSessions,
          nextStopColumns
        ),
        stationarySince: deliveryTrackingSessions.stationarySince,
        stationaryLatitude: deliveryTrackingSessions.stationaryLatitude,
        stationaryLongitude: deliveryTrackingSessions.stationaryLongitude,
        stationaryPointAt: deliveryTrackingSessions.stationaryPointAt,
        lastPointAt: sql<Date | null>`(
          SELECT max(p.captured_at) FROM delivery_tracking_points p
          WHERE p.session_id = ${deliveryTrackingSessions.id}
        )`.mapWith(deliveryTrackingSessions.routeOffSince),
      })
      .from(deliveryTrackingSessions)
      .where(
        and(
          eq(deliveryTrackingSessions.deliveryId, deliveryId),
          isNull(deliveryTrackingSessions.endedAt)
        )
      )
      .orderBy(desc(deliveryTrackingSessions.serverStartedAt))
      .limit(1);

    if (!session) {
      return {
        remainingDistanceMeters: null,
        remainingDurationSeconds: null,
        eta: null,
        progressMayBeStale: false,
        offRouteMinutes: null,
        stoppedEnRoute: null,
      };
    }

    return {
      remainingDistanceMeters: session.remainingDistanceMeters,
      remainingDurationSeconds: session.remainingDurationSeconds,
      eta: toNextStopEta(
        session.etaAt,
        session.etaBasedOnAt,
        nextStop ?? { appointmentStart: null, appointmentEnd: null }
      ),
      progressMayBeStale: session.progressMayBeStale,
      offRouteMinutes: offRouteMinutes(
        session.routeOffSince,
        session.lastPointAt
      ),
      stoppedEnRoute: stoppedEnRoute(stationaryPeriodOf(session), Date.now()),
    };
  }

  /**
   * The number the organization saved for a request's email: on its roster,
   * else in the driver list of the load's carrier.
   */
  private async findSavedDriverPhone(
    organizationId: string,
    email: string,
    carrierId: string | null
  ) {
    const lowered = email.toLowerCase();

    const [rosterDriver] = await this.txHost.tx
      .select({ phone: rosterDrivers.phone })
      .from(rosterDrivers)
      .where(
        and(
          eq(rosterDrivers.organizationId, organizationId),
          eq(rosterDrivers.email, lowered)
        )
      )
      .limit(1);

    if (rosterDriver?.phone || carrierId === null) {
      return rosterDriver?.phone ?? null;
    }

    const [carrierDriver] = await this.txHost.tx
      .select({ phone: carrierDrivers.phone })
      .from(carrierDrivers)
      .where(
        and(
          eq(carrierDrivers.carrierId, carrierId),
          eq(carrierDrivers.email, lowered),
          isNull(carrierDrivers.archivedAt)
        )
      )
      .limit(1);

    return carrierDriver?.phone ?? null;
  }

  /**
   * The accepting driver's name and profile picture, and phone only once
   * Better Auth has verified it.
   */
  private async findDriverContact(userId: string) {
    const [user] = await this.txHost.tx
      .select({
        name: users.name,
        image: users.image,
        phoneNumber: users.phoneNumber,
        phoneNumberVerified: users.phoneNumberVerified,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      return null;
    }

    return {
      name: user.name,
      image: user.image,
      phone: user.phoneNumberVerified ? user.phoneNumber : null,
    };
  }
}
