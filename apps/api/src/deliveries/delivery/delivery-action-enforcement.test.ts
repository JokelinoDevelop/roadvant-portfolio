import { TransactionHost } from "@nestjs-cls/transactional";
import { describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import type {
  Delivery,
  DeliveryStop,
  DriverRequest,
} from "@/core/database/schemas";
import type { OutboxWriter } from "@/core/outbox/outbox-writer.service";
import type { CustomersService } from "@/customers/customers.service";
import { GeofenceShapesService } from "@/geofences/geofence-shapes.service";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import type { DetentionService } from "../accessorials/detention/detention.service";
import type { ActivityWriterRepository } from "../activity/activity-writer.repository";
import type { DeliveryCheckInsRepository } from "../check-ins/delivery-check-ins.repository";
import type { DeliveriesReadRepository } from "../delivery/deliveries-read.repository";
import type { DeliveriesRepository } from "../delivery/deliveries.repository";
import type { DeliveryBoardSummaryRepository } from "../delivery/delivery-board-summary.repository";
import type { DeliveryListRepository } from "../delivery/delivery-list.repository";
import type { DeliveryLivePositionsRepository } from "../delivery/delivery-live-positions.repository";
import {
  DeliveryAlreadyTerminalException,
  DeliveryLifecycleTransactionRequiredError,
  DeliveryCannotBeCompletedException,
  DeliveryNotReadyForDriverRequestException,
  DeliveryStopsMustBeDepartedException,
  TerminalDeliveryCannotBeEditedException,
} from "../delivery/delivery.exceptions";
import { DeliveryPolicy } from "../delivery/delivery.policy";
import { BrokerDriverRequestsService } from "../driver-requests/broker-driver-requests.service";
import type { DriverRequestRevocationService } from "../driver-requests/driver-request-revocation.service";
import { PendingDriverRequestRequiredException } from "../driver-requests/driver-requests.exceptions";
import type { DriverRequestsRepository } from "../driver-requests/driver-requests.repository";
import type { RequestEmailDispatchRepository } from "../email/request-email.repository";
import { StopLocationsService } from "../stops/stop-locations.service";
import type { StopPlansRepository } from "../stops/stop-plans.repository";
import { StopPlansService } from "../stops/stop-plans.service";
import type { TrackingClosureService } from "../tracking/tracking-closure.service";
import { DeliveriesService } from "./deliveries.service";
import type { DeliveryCarrierService } from "./delivery-carrier.service";
import { DeliveryQueriesService } from "./delivery-queries.service";
import type { DeliveryRosterDriverService } from "./delivery-roster-driver.service";
import type { DeliveryTransactionsService } from "./delivery-transactions.service";

const organizationId = "11111111-1111-4111-8111-111111111111";
const deliveryId = "22222222-2222-4222-8222-222222222222";
const actorId = "33333333-3333-4333-8333-333333333333";
const now = new Date("2026-09-20T12:00:00.000Z");
function delivery(status: Delivery["status"]): Delivery {
  return {
    id: deliveryId,
    organizationId,
    customerId: "33333333-3333-4333-8333-333333333333",
    loadNumber: "LOAD-1",
    customerReference: null,
    carrierReference: null,
    notes: null,
    rateCents: null,
    carrierId: null,
    rosterDriverId: null,
    carrierRateCents: null,
    driverPayCents: null,
    carrierDetentionFreeMinutes: null,
    carrierDetentionRateCents: null,
    truckNumber: null,
    trailerNumber: null,
    equipmentType: null,
    trailerLengthFt: null,
    weightLb: null,
    palletCount: null,
    drivingDistanceMeters: null,
    drivingLegDistancesMeters: null,
    drivingDurationSeconds: null,
    drivingDistanceRouteKey: null,
    status,
    createdBy: actorId,
    completedAt: null,
    completedBy: null,
    cancelledAt: null,
    cancelledBy: null,
    cancelledAssignmentId: null,
    attentionSnoozedUntil: null,
    createdAt: now,
    updatedAt: now,
  };
}

function stop(
  type: DeliveryStop["type"],
  departedAt: Date | null = null
): DeliveryStop {
  return {
    id:
      type === "pickup"
        ? "44444444-4444-4444-8444-444444444444"
        : "55555555-5555-4555-8555-555555555555",
    deliveryId,
    position: type === "pickup" ? 0 : 1,
    type,
    locationName: type === "pickup" ? "Origin" : "Destination",
    street: "1 Main",
    city: "Skopje",
    region: null,
    postalCode: null,
    country: "MK",
    timeZone: "UTC",
    appointmentStart: null,
    appointmentEnd: null,
    instructions: null,
    customerLocationId: null,
    latitude: null,
    longitude: null,
    geocodeStatus: "pending",
    geoPosition: null,
    arrivalRadiusMeters: null,
    arrivalOutline: null,
    arrivalSource: null,
    departureSource: null,
    arrivalVisitId: null,
    departureVisitId: null,
    arrivalFarFromStopAt: null,
    visitedOutOfOrderAt: null,
    arrivedAt: null,
    departedAt,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

function driverRequest(state: DriverRequest["state"]): DriverRequest {
  return {
    id: "66666666-6666-4666-8666-666666666666",
    deliveryId,
    email: "driver@example.com",
    matchedUserId: null,
    state,
    senderId: actorId,
    carrierId: null,
    carrierDetentionFreeMinutes: null,
    carrierDetentionRateCents: null,
    expiresAt: null,
    seenAt: null,
    sentAt: now,
    acceptedAt: null,
    acceptedBy: null,
    startedAt: null,
    cancelledAt: null,
    cancelledBy: null,
    declinedAt: null,
    declinedBy: null,
    revokedAt: null,
    revokedBy: null,
    transitionedBy: null,
    createdAt: now,
    updatedAt: now,
  };
}

function deliveryTransactionHost() {
  const transactionHost = mock<TransactionHost<DrizzleTransactionAdapter>>();
  transactionHost.isTransactionActive.mockReturnValue(true);

  return transactionHost;
}

function deliveryTransactions() {
  const transactions = mock<DeliveryTransactionsService>();

  transactions.withLockedDelivery.mockImplementation((_id, _drivers, work) =>
    work()
  );

  return transactions;
}

describe("delivery action enforcement", () => {
  it.each(["complete", "cancel"] as const)(
    "rejects %s outside a transaction before accessing delivery state",
    async (action) => {
      const deliveriesRepository = mock<DeliveriesRepository>();

      const transactionHost =
        mock<TransactionHost<DrizzleTransactionAdapter>>();

      transactionHost.isTransactionActive.mockReturnValue(false);

      const service = new DeliveriesService(
        deliveriesRepository,
        mock<DriverRequestsRepository>(),
        mock<DriverRequestRevocationService>(),
        mock<CustomersService>(),
        mock<DeliveryCarrierService>(),
        mock<DeliveryRosterDriverService>(),
        mock<StopLocationsService>(),
        transactionHost,
        mock<TrackingClosureService>(),
        mock<OutboxWriter>()
      );

      await expect(
        service[action](organizationId, deliveryId, actorId)
      ).rejects.toBeInstanceOf(DeliveryLifecycleTransactionRequiredError);

      expect(deliveriesRepository.findByIdForUpdate).not.toHaveBeenCalled();
      expect(deliveriesRepository.updateLifecycle).not.toHaveBeenCalled();
    }
  );

  it("updates delivery details without requiring the dispatcher read model", async () => {
    const deliveriesRepository = mock<DeliveriesRepository>();

    deliveriesRepository.findByIdForUpdate.mockResolvedValue(
      delivery("active")
    );

    deliveriesRepository.update.mockResolvedValue({
      ...delivery("active"),
      notes: "Updated",
    });

    const service = new DeliveriesService(
      deliveriesRepository,
      mock<DriverRequestsRepository>(),
      mock<DriverRequestRevocationService>(),
      mock<CustomersService>(),
      mock<DeliveryCarrierService>(),
      mock<DeliveryRosterDriverService>(),
      mock<StopLocationsService>(),
      deliveryTransactionHost(),
      mock<TrackingClosureService>(),
      mock<OutboxWriter>()
    );

    await expect(
      service.update(
        organizationId,
        deliveryId,
        { actorId, scope: ALL_CUSTOMERS_SCOPE },
        { notes: "Updated" }
      )
    ).resolves.toBe(deliveryId);

    expect(deliveriesRepository.update).toHaveBeenCalledWith(
      organizationId,
      deliveryId,
      { notes: "Updated" },
      undefined
    );
  });

  it("returns state-eligible detail actions without actor permission", async () => {
    const deliveriesReadRepository = mock<DeliveriesReadRepository>();
    const current = delivery("active");

    deliveriesReadRepository.findDetail.mockResolvedValue({
      delivery: current,
      customer: {
        id: current.customerId,
        name: "Customer",

        archivedAt: null,
      },
      carrier: null,
      rosterDriver: null,
      stops: [],
      remainingDistanceMeters: null,
      remainingDurationSeconds: null,
      createdBy: null,
      lastCustomerNotice: null,
      eta: null,
      progressMayBeStale: false,
      offRouteMinutes: null,
      stoppedEnRoute: null,
      request: null,
    });

    const service = new DeliveryQueriesService(
      deliveriesReadRepository,
      mock<DeliveryListRepository>(),
      mock<DeliveryLivePositionsRepository>(),
      mock<DeliveryBoardSummaryRepository>(),
      mock<DeliveryCheckInsRepository>(),
      new DeliveryPolicy()
    );

    const response = await service.get(organizationId, deliveryId);

    expect(response.eligibleActions).toStrictEqual([
      "edit",
      "replace_stops",
      "cancel",
      "record_stop_progress",
    ]);

    expect(response).not.toHaveProperty("allowedActions");
  });

  it("rejects edits to a terminal delivery before writing", async () => {
    const deliveriesRepository = mock<DeliveriesRepository>();
    const driverRequestsRepository = mock<DriverRequestsRepository>();
    const requestRevocation = mock<DriverRequestRevocationService>();
    const current = delivery("completed");

    deliveriesRepository.findByIdForUpdate.mockResolvedValue(current);

    const service = new DeliveriesService(
      deliveriesRepository,
      driverRequestsRepository,
      requestRevocation,
      mock<CustomersService>(),
      mock<DeliveryCarrierService>(),
      mock<DeliveryRosterDriverService>(),
      mock<StopLocationsService>(),
      deliveryTransactionHost(),
      mock<TrackingClosureService>(),
      mock<OutboxWriter>()
    );

    await expect(
      service.update(
        organizationId,
        deliveryId,
        { actorId, scope: ALL_CUSTOMERS_SCOPE },
        { notes: "Changed" }
      )
    ).rejects.toBeInstanceOf(TerminalDeliveryCannotBeEditedException);

    expect(deliveriesRepository.update).not.toHaveBeenCalled();
  });

  it("rejects cancellation of a terminal delivery before lifecycle writes", async () => {
    const deliveriesRepository = mock<DeliveriesRepository>();
    const driverRequestsRepository = mock<DriverRequestsRepository>();
    const requestRevocation = mock<DriverRequestRevocationService>();
    const current = delivery("cancelled");

    deliveriesRepository.findByIdForUpdate.mockResolvedValue(current);
    deliveriesRepository.updateLifecycle.mockResolvedValue(current);

    const service = new DeliveriesService(
      deliveriesRepository,
      driverRequestsRepository,
      requestRevocation,
      mock<CustomersService>(),
      mock<DeliveryCarrierService>(),
      mock<DeliveryRosterDriverService>(),
      mock<StopLocationsService>(),
      deliveryTransactionHost(),
      mock<TrackingClosureService>(),
      mock<OutboxWriter>()
    );

    await expect(
      service.cancel(organizationId, deliveryId, actorId)
    ).rejects.toBeInstanceOf(DeliveryAlreadyTerminalException);

    expect(deliveriesRepository.updateLifecycle).not.toHaveBeenCalled();
  });

  it("rejects draft completion before reading stop readiness", async () => {
    const deliveriesRepository = mock<DeliveriesRepository>();
    const driverRequestsRepository = mock<DriverRequestsRepository>();
    const requestRevocation = mock<DriverRequestRevocationService>();
    const current = delivery("draft");

    deliveriesRepository.findByIdForUpdate.mockResolvedValue(current);

    const service = new DeliveriesService(
      deliveriesRepository,
      driverRequestsRepository,
      requestRevocation,
      mock<CustomersService>(),
      mock<DeliveryCarrierService>(),
      mock<DeliveryRosterDriverService>(),
      mock<StopLocationsService>(),
      deliveryTransactionHost(),
      mock<TrackingClosureService>(),
      mock<OutboxWriter>()
    );

    await expect(
      service.complete(organizationId, deliveryId, actorId)
    ).rejects.toBeInstanceOf(DeliveryCannotBeCompletedException);

    expect(deliveriesRepository.findCurrentStops).not.toHaveBeenCalled();
    expect(deliveriesRepository.updateLifecycle).not.toHaveBeenCalled();
  });

  it("rejects completion when any current stop has not departed", async () => {
    const deliveriesRepository = mock<DeliveriesRepository>();
    const driverRequestsRepository = mock<DriverRequestsRepository>();
    const requestRevocation = mock<DriverRequestRevocationService>();
    const current = delivery("active");
    deliveriesRepository.findByIdForUpdate.mockResolvedValue(current);

    deliveriesRepository.findCurrentStops.mockResolvedValue([
      stop("pickup", now),
      stop("dropoff"),
    ]);

    const service = new DeliveriesService(
      deliveriesRepository,
      driverRequestsRepository,
      requestRevocation,
      mock<CustomersService>(),
      mock<DeliveryCarrierService>(),
      mock<DeliveryRosterDriverService>(),
      mock<StopLocationsService>(),
      deliveryTransactionHost(),
      mock<TrackingClosureService>(),
      mock<OutboxWriter>()
    );

    await expect(
      service.complete(organizationId, deliveryId, actorId)
    ).rejects.toBeInstanceOf(DeliveryStopsMustBeDepartedException);

    expect(deliveriesRepository.updateLifecycle).not.toHaveBeenCalled();
    expect(requestRevocation.revoke).not.toHaveBeenCalled();
  });

  it("rejects stop-plan changes on a terminal delivery before reading or writing stops", async () => {
    const deliveriesRepository = mock<DeliveriesRepository>();
    const stopPlansRepository = mock<StopPlansRepository>();

    deliveriesRepository.findByIdForUpdate.mockResolvedValue(
      delivery("completed")
    );

    const service = new StopPlansService(
      deliveriesRepository,
      stopPlansRepository,
      mock<StopLocationsService>(),
      mock<DetentionService>(),
      mock<DriverRequestsRepository>(),
      mock<GeofenceShapesService>(),
      mock<OutboxWriter>()
    );

    await expect(
      service.replace(organizationId, deliveryId, [
        { type: "pickup", timeZone: "UTC" },
      ])
    ).rejects.toBeInstanceOf(TerminalDeliveryCannotBeEditedException);

    expect(stopPlansRepository.findCurrent).not.toHaveBeenCalled();
    expect(stopPlansRepository.replace).not.toHaveBeenCalled();
  });

  it("rejects an unready request before revoking or creating request state", async () => {
    const driverRequestsRepository = mock<DriverRequestsRepository>();
    const deliveriesRepository = mock<DeliveriesRepository>();
    const stopPlansRepository = mock<StopPlansRepository>();
    const emailDispatchRepository = mock<RequestEmailDispatchRepository>();
    const requestRevocation = mock<DriverRequestRevocationService>();
    const activityWriter = mock<ActivityWriterRepository>();

    deliveriesRepository.findByIdForUpdate.mockResolvedValue(
      delivery("active")
    );

    stopPlansRepository.findCurrent.mockResolvedValue([
      { ...stop("pickup"), street: " " },
      stop("dropoff"),
    ]);

    const service = new BrokerDriverRequestsService(
      driverRequestsRepository,
      deliveriesRepository,
      stopPlansRepository,
      emailDispatchRepository,
      requestRevocation,
      activityWriter,
      deliveryTransactions(),
      mock<DeliveryRosterDriverService>(),
      mock<OutboxWriter>()
    );

    await expect(
      service.sendTransaction(organizationId, deliveryId, actorId, {
        email: "driver@example.com",
      })
    ).rejects.toBeInstanceOf(DeliveryNotReadyForDriverRequestException);

    expect(driverRequestsRepository.create).not.toHaveBeenCalled();
    expect(requestRevocation.revoke).not.toHaveBeenCalled();
  });

  it.each([
    ["a terminal delivery", delivery("cancelled"), driverRequest("pending")],
    [
      "an accepted request",
      delivery("awaiting_driver"),
      driverRequest("accepted"),
    ],
  ] as const)(
    "does not create a dispatch for a retry of %s",
    async (_description, current, request) => {
      const driverRequestsRepository = mock<DriverRequestsRepository>();
      const deliveriesRepository = mock<DeliveriesRepository>();
      const stopPlansRepository = mock<StopPlansRepository>();
      const emailDispatchRepository = mock<RequestEmailDispatchRepository>();
      const requestRevocation = mock<DriverRequestRevocationService>();
      const activityWriter = mock<ActivityWriterRepository>();

      deliveriesRepository.findByIdForUpdate.mockResolvedValue(current);
      driverRequestsRepository.findActiveById.mockResolvedValue(request);

      const service = new BrokerDriverRequestsService(
        driverRequestsRepository,
        deliveriesRepository,
        stopPlansRepository,
        emailDispatchRepository,
        requestRevocation,
        activityWriter,
        deliveryTransactions(),
        mock<DeliveryRosterDriverService>(),
        mock<OutboxWriter>()
      );

      await expect(
        service.retryEmailTransaction(organizationId, deliveryId, "request-1")
      ).rejects.toBeInstanceOf(PendingDriverRequestRequiredException);

      expect(emailDispatchRepository.create).not.toHaveBeenCalled();
    }
  );
});
