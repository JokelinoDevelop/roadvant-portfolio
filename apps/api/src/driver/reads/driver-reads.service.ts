import { Injectable } from "@nestjs/common";

import { buildPaginatedResponse } from "@/common/schemas/pagination.schema";
import { driverPayCents } from "@/deliveries/delivery/carrier-pay";
import {
  ratePerMileCents,
  toLoadDetails,
} from "@/deliveries/delivery/load-details";
import { DriverRequestNotFoundException } from "@/deliveries/driver-requests/driver-requests.exceptions";
import { currentDrivingDistance } from "@/deliveries/routing/route-key";

import { DriverReadsRepository } from "./driver-reads.repository";
import type { DriverPosition, DriverReadView } from "./driver-visibility";

/** About a day and a half of one-per-minute points: enough context for the map. */
const DRIVER_PATH_POINT_LIMIT = 2000;

@Injectable()
export class DriverReadsService {
  constructor(private readonly reads: DriverReadsRepository) {}

  /**
   * A driver assigned a load before they had a verified account becomes its
   * driver the first time they open their loads.
   */
  private async claimAssignments(userId: string, verifiedEmail: string | null) {
    if (verifiedEmail) {
      await this.reads.claimAssignments(userId, verifiedEmail);
    }
  }

  async listForDriver(
    userId: string,
    verifiedEmail: string | null,
    page: number,
    pageSize: number,
    view?: DriverReadView,
    position?: DriverPosition
  ) {
    await this.claimAssignments(userId, verifiedEmail);

    const { rows, total } = await this.reads.listForDriver(
      userId,
      verifiedEmail,
      page,
      pageSize,
      view,
      position
    );

    const [stops, trackingSessions] = await Promise.all([
      this.reads.listRouteStops(rows.map(({ delivery }) => delivery.id)),
      this.reads.listLatestTrackingSessions(
        rows.map(({ request }) => request.id)
      ),
    ]);

    const routes = new Map<string, typeof stops>();

    for (const stop of stops) {
      const route = routes.get(stop.deliveryId) ?? [];
      route.push(stop);
      routes.set(stop.deliveryId, route);
    }

    const trackingByRequest = new Map(
      trackingSessions.map(({ requestId, ...session }) => [requestId, session])
    );

    return buildPaginatedResponse(
      rows.map(
        ({
          request,
          delivery,
          brokerName,
          carrierName,
          pickupDistanceMeters,
        }) => {
          const route = routes.get(delivery.id) ?? [];
          const { seenAt, ...requestFields } = request;
          const drivingDistanceMeters = currentDrivingDistance(delivery, route);
          const payCents = driverPayCents(delivery);

          return {
            ...requestFields,
            deliveryId: delivery.id,
            loadNumber: delivery.loadNumber,
            deliveryStatus: delivery.status,
            completedAt: delivery.completedAt,
            brokerName,
            carrierName,
            rateCents: payCents,
            drivingDistanceMeters,
            ratePerMileCents: ratePerMileCents(payCents, drivingDistanceMeters),
            truckNumber: delivery.truckNumber,
            trailerNumber: delivery.trailerNumber,
            ...toLoadDetails(delivery),
            isUnseen: request.state === "pending" && seenAt === null,
            pickupDistanceMeters,
            pickup: route.find((stop) => stop.type === "pickup") ?? null,
            dropoff: route.findLast((stop) => stop.type === "dropoff") ?? null,
            stopProgress: summarizeStopProgress(route),
            tracking: trackingByRequest.get(request.id) ?? null,
          };
        }
      ),
      { page, pageSize, total }
    );
  }

  async getForDriver(
    userId: string,
    verifiedEmail: string | null,
    requestId: string
  ) {
    await this.claimAssignments(userId, verifiedEmail);

    const row = await this.reads.findForDriver(
      requestId,
      userId,
      verifiedEmail
    );

    if (!row) {
      throw new DriverRequestNotFoundException();
    }

    const stops = await this.reads.listStops(row.delivery.id);
    const drivingDistanceMeters = currentDrivingDistance(row.delivery, stops);
    const payCents = driverPayCents(row.delivery);

    return {
      ...row.request,
      delivery: row.delivery,
      brokerName: row.brokerName,
      carrierName: row.carrierName,
      rateCents: payCents,
      drivingDistanceMeters,
      ratePerMileCents: ratePerMileCents(payCents, drivingDistanceMeters),
      truckNumber: row.delivery.truckNumber,
      trailerNumber: row.delivery.trailerNumber,
      ...toLoadDetails(row.delivery),
      stops: stops.map(({ latitude, longitude, ...stop }) => ({
        ...stop,
        coordinates:
          latitude === null || longitude === null
            ? null
            : { latitude, longitude },
      })),
      tracking: await this.reads.findLatestTrackingSession(requestId),
    };
  }

  /**
   * The breadcrumb for the driver's own accepted delivery, oldest first. Only
   * the latest points are returned; `truncated` says older ones were left out.
   */
  async getPathForDriver(userId: string, requestId: string) {
    const row = await this.reads.findForDriver(requestId, userId, null);

    if (!row) {
      throw new DriverRequestNotFoundException();
    }

    const points = await this.reads.listRecentPath(
      requestId,
      userId,
      DRIVER_PATH_POINT_LIMIT + 1
    );

    return {
      data: points.slice(0, DRIVER_PATH_POINT_LIMIT).toReversed(),
      truncated: points.length > DRIVER_PATH_POINT_LIMIT,
    };
  }

  /**
   * The loads the driver has. Their email only claims the ones assigned
   * before they had an account; it never admits pending offers here.
   */
  async listDeliveriesForDriver(
    userId: string,
    verifiedEmail: string | null,
    page: number,
    pageSize: number,
    view?: DriverReadView
  ) {
    await this.claimAssignments(userId, verifiedEmail);

    return this.listForDriver(userId, null, page, pageSize, view);
  }

  getDeliveryForDriver(userId: string, requestId: string) {
    // Accepted work uses matched user ID; email matching must not admit pending offers here.
    return this.getForDriver(userId, null, requestId);
  }
}

type RouteStop = Awaited<
  ReturnType<DriverReadsRepository["listRouteStops"]>
>[number];

/** Progress through the plan: stops departed and the first stop not yet departed. */
function summarizeStopProgress(route: RouteStop[]) {
  const nextIndex = route.findIndex((stop) => !stop.departedAt);
  const next = route[nextIndex];

  return {
    total: route.length,
    departed: route.filter((stop) => stop.departedAt).length,
    next: next ? { ...next, number: nextIndex + 1 } : null,
  };
}
