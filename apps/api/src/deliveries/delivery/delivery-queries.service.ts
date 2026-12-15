import { Injectable } from "@nestjs/common";

import { buildPaginatedResponse } from "@/common/schemas/pagination.schema";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import { DeliveryCheckInsRepository } from "../check-ins/delivery-check-ins.repository";
import { DriverRequestState } from "../delivery.enums";
import {
  stationaryPeriodOf,
  stoppedEnRoute,
} from "../geofencing/stopped-en-route";
import {
  currentDrivingDuration,
  currentLegDistances,
} from "../routing/route-key";
import { loadCostCents, marginCents } from "./carrier-pay";
import { DeliveriesReadRepository } from "./deliveries-read.repository";
import { DeliveryBoardSummaryRepository } from "./delivery-board-summary.repository";
import type { DeliveryDetailSnapshot } from "./delivery-detail.types";
import { DeliveryListRepository } from "./delivery-list.repository";
import { DeliveryLivePositionsRepository } from "./delivery-live-positions.repository";
import { DeliveryNotFoundException } from "./delivery.exceptions";
import { DeliveryPolicy, isRequestExpired } from "./delivery.policy";
import type {
  DeliveryListFilters,
  DeliveryListQuery,
} from "./dto/delivery-list.dto";
import { toLoadDetails } from "./load-details";

@Injectable()
export class DeliveryQueriesService {
  constructor(
    private readonly deliveriesReadRepository: DeliveriesReadRepository,
    private readonly deliveryListRepository: DeliveryListRepository,
    private readonly livePositionsRepository: DeliveryLivePositionsRepository,
    private readonly boardSummaryRepository: DeliveryBoardSummaryRepository,
    private readonly checkIns: DeliveryCheckInsRepository,
    private readonly deliveryPolicy: DeliveryPolicy
  ) {}

  /**
   * One list page with each row's route summary and state-eligible actions;
   * the caller filters actions by the actor's permission.
   */
  async list(
    organizationId: string,
    viewerId: string,
    customerScope: CustomerScope,
    query: DeliveryListQuery
  ) {
    const { data, total, ...counts } = await this.deliveryListRepository.list(
      organizationId,
      viewerId,
      customerScope,
      query
    );

    const rows = data.map(({ stops, currentRequest, ...row }) => ({
      ...row,
      currentRequest: currentRequest
        ? {
            id: currentRequest.id,
            email: currentRequest.email,
            state: currentRequest.state,
            expired: currentRequest.expired,
            assigned: currentRequest.assigned,
            driverName: currentRequest.driverName,
            rosterDriverName: currentRequest.rosterDriverName,
            driverPhone: currentRequest.driverPhone,
          }
        : null,
      eligibleActions: this.deliveryPolicy.availableActions({
        status: row.status,
        stops,
        request: currentRequest,
      }),
    }));

    const page = buildPaginatedResponse(rows, {
      page: query.page,
      pageSize: query.pageSize,
      total,
    });

    return {
      ...page,
      meta: { ...page.meta, ...counts },
    };
  }

  /** The dispatch board's headline figures within the member's customer scope. */
  boardSummary(
    organizationId: string,
    viewerId: string,
    customerScope: CustomerScope
  ) {
    return this.boardSummaryRepository.summary(
      organizationId,
      viewerId,
      customerScope
    );
  }

  /**
   * Each tracked delivery's latest saved point, for the list's map board.
   * Planned stops are queried only when no truck reports, since the board
   * frames the trucks otherwise.
   */
  async livePositions(
    organizationId: string,
    viewerId: string,
    customerScope: CustomerScope,
    filters: DeliveryListFilters
  ) {
    const nowMs = Date.now();

    const latest = await this.livePositionsRepository.findLatest(
      organizationId,
      viewerId,
      customerScope,
      filters
    );

    const positions = latest.map((position) => ({
      deliveryId: position.deliveryId,
      loadNumber: position.loadNumber,
      latitude: position.latitude,
      longitude: position.longitude,
      capturedAt: position.capturedAt,
      stoppedMinutes:
        stoppedEnRoute(stationaryPeriodOf(position), nowMs)?.minutes ?? null,
    }));

    if (positions.length > 0) {
      return { data: positions, plannedStops: [] };
    }

    const plannedStops = await this.livePositionsRepository.findPlannedStops(
      organizationId,
      viewerId,
      customerScope,
      filters
    );

    return { data: positions, plannedStops };
  }

  async get(
    organizationId: string,
    id: string
  ): Promise<DeliveryDetailSnapshot> {
    const detail = await this.deliveriesReadRepository.findDetail(
      organizationId,
      id
    );

    if (!detail) {
      throw new DeliveryNotFoundException();
    }

    const latestCheckIn = await this.checkIns.findLatest(id);

    const { delivery, customer, carrier, rosterDriver, request } = detail;
    const legDistances = currentLegDistances(delivery, detail.stops);

    const stops = detail.stops.map((stop, index) => ({
      ...withCoordinates(stop),
      legDistanceMeters: legDistances[index] ?? null,
    }));

    const nextStop = stops.find((stop) => !stop.departedAt) ?? null;

    const requestExpired =
      request?.state === DriverRequestState.Pending &&
      isRequestExpired(request.expiresAt, new Date());

    return {
      id: delivery.id,
      organizationId: delivery.organizationId,
      loadNumber: delivery.loadNumber,
      customer,
      customerReference: delivery.customerReference,
      carrierReference: delivery.carrierReference,
      notes: delivery.notes,
      rateCents: delivery.rateCents,
      carrier,
      rosterDriver,
      carrierRateCents: delivery.carrierRateCents,
      driverPayCents: delivery.driverPayCents,
      marginCents: marginCents(delivery.rateCents, loadCostCents(delivery)),
      truckNumber: delivery.truckNumber,
      trailerNumber: delivery.trailerNumber,
      ...toLoadDetails(delivery),
      status: delivery.status,
      createdAt: delivery.createdAt,
      createdBy: detail.createdBy,
      updatedAt: delivery.updatedAt,
      stops,
      currentRequest: request
        ? {
            id: request.id,
            email: request.email,
            state: request.state,
            emailStatus: request.emailStatus,
            expiresAt: request.expiresAt,
            expired: requestExpired,
            assigned:
              request.state === DriverRequestState.Accepted &&
              request.acceptedBy === null,
            driverName: request.driverName,
            driverImage: request.driverImage,
            driverPhone: request.driverPhone,
          }
        : null,
      nextStop,
      drivingDurationSeconds: currentDrivingDuration(delivery, detail.stops),
      remainingDistanceMeters: detail.remainingDistanceMeters,
      remainingDurationSeconds: detail.remainingDurationSeconds,
      eta: detail.eta,
      progressMayBeStale: detail.progressMayBeStale,
      offRouteMinutes: detail.offRouteMinutes,
      stoppedEnRoute: detail.stoppedEnRoute,
      latestCheckIn,
      lastCustomerNotice: detail.lastCustomerNotice,
      eligibleActions: this.deliveryPolicy.availableActions({
        status: delivery.status,
        stops,
        request: request
          ? {
              state: request.state,
              emailStatus: request.emailStatus,
              expired: requestExpired,
            }
          : null,
      }),
    };
  }
}

/** Exposes a stop's geocoded position as one nullable pair, never half a coordinate. */
function withCoordinates<
  Stop extends { latitude: number | null; longitude: number | null },
>({ latitude, longitude, ...stop }: Stop) {
  return {
    ...stop,
    coordinates:
      latitude === null || longitude === null ? null : { latitude, longitude },
  };
}
