import { Transactional } from "@nestjs-cls/transactional";
import { Injectable, Logger } from "@nestjs/common";

import { isUniqueViolation } from "@/common/database/errors";
import type { Delivery, DriverRequest } from "@/core/database/schemas";
import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";

import {
  dispatchActivityId,
  requestActivityId,
} from "../activity/activity-event";
import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import {
  DeliveryActivityKind,
  DeliveryStatus,
  DriverRequestAction,
  RequestEmailDispatchStatus,
} from "../delivery.enums";
import { DeliveriesRepository } from "../delivery/deliveries.repository";
import { DeliveryRosterDriverService } from "../delivery/delivery-roster-driver.service";
import { DeliveryTransactionsService } from "../delivery/delivery-transactions.service";
import {
  DeliveryNotFoundException,
  DeliveryNotReadyForDriverRequestException,
} from "../delivery/delivery.exceptions";
import {
  hasFailedEmailDispatch,
  isActiveRequest,
  isDeliveryOpen,
  isPendingRequest,
  isRequestExpired,
  readyStopsIssue,
} from "../delivery/delivery.policy";
import { RequestEmailDispatchRepository } from "../email/request-email.repository";
import { StopPlansRepository } from "../stops/stop-plans.repository";
import { DriverRequestRevocationService } from "./driver-request-revocation.service";
import {
  ActiveDriverRequestExistsException,
  DeliveryCannotBeAssignedException,
  DriverRequestExpiryNotInFutureException,
  DriverRequestForEmailAlreadyActiveException,
  DriverRequestNoLongerActiveException,
  FailedEmailDispatchRequiredException,
  PendingDriverRequestRequiredException,
} from "./driver-requests.exceptions";
import { DriverRequestsRepository } from "./driver-requests.repository";
import type {
  DriverRequestActionResponseInput,
  DriverRequestRecipient,
} from "./dto/driver-request.dto";

type DriverAccount = Awaited<
  ReturnType<DriverRequestsRepository["findDriverAccount"]>
>;

/** The shortest offer a broker can send; expiries must be at least this far out. */
const MIN_REQUEST_LIFETIME_MS = 60_000;

@Injectable()
export class BrokerDriverRequestsService {
  private readonly logger = new Logger(BrokerDriverRequestsService.name);

  constructor(
    private readonly driverRequestsRepository: DriverRequestsRepository,
    private readonly deliveriesRepository: DeliveriesRepository,
    private readonly stopPlansRepository: StopPlansRepository,
    private readonly emailDispatchRepository: RequestEmailDispatchRepository,
    private readonly requestRevocation: DriverRequestRevocationService,
    private readonly activityWriter: ActivityWriterRepository,
    private readonly transactions: DeliveryTransactionsService,
    private readonly deliveryRosterDriver: DeliveryRosterDriverService,
    private readonly outbox: OutboxWriter
  ) {}

  async send(
    organizationId: string,
    deliveryId: string,
    senderId: string,
    recipient: DriverRequestRecipient,
    expiresAt: Date | null
  ): Promise<DriverRequestActionResponseInput> {
    try {
      const sent = await this.sendTransaction(
        organizationId,
        deliveryId,
        senderId,
        recipient,
        expiresAt
      );

      return sent.response;
    } catch (error) {
      if (
        isUniqueViolation(error, "driver_requests_one_active_per_delivery_uidx")
      ) {
        throw new ActiveDriverRequestExistsException();
      }

      throw error;
    }
  }

  async sendTransaction(
    organizationId: string,
    deliveryId: string,
    senderId: string,
    recipient: DriverRequestRecipient,
    expiresAt: Date | null = null
  ) {
    // An own driver gets the load at once, so their account is locked with
    // the delivery, as it is when a driver accepts.
    const account = await this.driverRequestsRepository.findDriverAccount(
      organizationId,
      recipient
    );

    return this.transactions.withLockedDelivery(
      deliveryId,
      account ? [account.userId] : [],
      () =>
        this.sendLocked(
          organizationId,
          deliveryId,
          senderId,
          recipient,
          expiresAt,
          account
        )
    );
  }

  /**
   * An own driver is assigned: the request is accepted from the start and
   * the load becomes active. Anyone else is asked, and the load waits for
   * their answer.
   */
  private async sendLocked(
    organizationId: string,
    deliveryId: string,
    senderId: string,
    recipient: DriverRequestRecipient,
    expiresAt: Date | null,
    account: DriverAccount | null
  ): Promise<{
    response: DriverRequestActionResponseInput;
    dispatchId: string;
  }> {
    const delivery = await this.deliveriesRepository.findByIdForUpdate(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    if (!isDeliveryOpen(delivery.status)) {
      throw new DeliveryCannotBeAssignedException();
    }

    const now = new Date();

    // A margin keeps the DB's `expires_at > sent_at` check from racing the request.
    if (
      expiresAt &&
      expiresAt.getTime() < now.getTime() + MIN_REQUEST_LIFETIME_MS
    ) {
      throw new DriverRequestExpiryNotInFutureException();
    }

    const stops = await this.stopPlansRepository.findCurrent(deliveryId);
    const readinessIssue = readyStopsIssue(stops);

    if (readinessIssue !== null) {
      throw new DeliveryNotReadyForDriverRequestException(readinessIssue);
    }

    const { email, ownDriver } =
      await this.deliveryRosterDriver.resolveRequestRecipient(
        organizationId,
        delivery,
        recipient,
        senderId
      );

    await this.revokePreviousRequest(delivery, senderId, email, ownDriver, now);

    const request = ownDriver
      ? await this.driverRequestsRepository.createAssigned(
          deliveryId,
          senderId,
          email,
          // The account read before the lock, if it is still this driver's.
          account?.email === email ? account.userId : null,
          now
        )
      : // Whose driver this is, so detention follows the carrier of the trip.
        await this.driverRequestsRepository.create(
          deliveryId,
          senderId,
          email,
          expiresAt,
          {
            carrierId: delivery.carrierId,
            carrierDetentionFreeMinutes: delivery.carrierDetentionFreeMinutes,
            carrierDetentionRateCents: delivery.carrierDetentionRateCents,
          }
        );

    const action = ownDriver
      ? DriverRequestAction.Assigned
      : DriverRequestAction.Sent;

    await this.activityWriter.append({
      id: requestActivityId(request.id, action),
      deliveryId,
      occurredAt: request.createdAt,
      actorId: senderId,
      details: {
        kind: DeliveryActivityKind.DriverRequest,
        requestId: request.id,
        email: request.email,
        action,
      },
    });

    // Notifications tell the driver (with a push) after commit.
    await this.outbox.add(OUTBOX_TOPICS.driverRequestSent, deliveryId, {
      version: 1,
      deliveryId,
      requestId: request.id,
      actorId: senderId,
      assigned: ownDriver ? true : undefined,
    });

    const queued = await this.queueEmailDispatch(deliveryId, request);

    const updated = await this.driverRequestsRepository.updateDeliveryStatus(
      deliveryId,
      ownDriver ? DeliveryStatus.Active : DeliveryStatus.AwaitingDriver
    );

    if (!updated) {
      throw new DeliveryNotFoundException();
    }

    return queued;
  }

  private async revokePreviousRequest(
    delivery: Delivery,
    senderId: string,
    email: string,
    ownDriver: boolean,
    now: Date
  ) {
    const previous = await this.driverRequestsRepository.findActive(
      delivery.id
    );

    if (previous) {
      // An expired offer no longer blocks anyone, including the same driver;
      // nor does an offer still open to the own driver now being assigned.
      const supersedable =
        isPendingRequest(previous) &&
        (ownDriver || isRequestExpired(previous.expiresAt, now));

      if (!supersedable && previous.email.toLowerCase() === email) {
        throw new DriverRequestForEmailAlreadyActiveException();
      }

      await this.requestRevocation.revoke(previous, delivery, senderId);
    }
  }

  revoke(
    organizationId: string,
    deliveryId: string,
    requestId: string,
    actorId: string
  ) {
    return this.transactions.withLockedDelivery(deliveryId, [], () =>
      this.revokeLocked(organizationId, deliveryId, requestId, actorId)
    );
  }

  private async revokeLocked(
    organizationId: string,
    deliveryId: string,
    requestId: string,
    actorId: string
  ): Promise<DriverRequestActionResponseInput> {
    const delivery = await this.deliveriesRepository.findByIdForUpdate(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    const activeRequest = await this.driverRequestsRepository.findActiveById(
      deliveryId,
      requestId
    );

    if (
      !isDeliveryOpen(delivery.status) ||
      !activeRequest ||
      !isActiveRequest(activeRequest)
    ) {
      throw new DriverRequestNoLongerActiveException();
    }

    await this.requestRevocation.revoke(activeRequest, delivery, actorId);

    const updated = await this.driverRequestsRepository.updateDeliveryStatus(
      deliveryId,
      DeliveryStatus.AwaitingDriver
    );

    if (!updated) {
      throw new DeliveryNotFoundException();
    }

    return { request: null };
  }

  async retryEmail(
    organizationId: string,
    deliveryId: string,
    requestId: string
  ): Promise<DriverRequestActionResponseInput> {
    const retried = await this.retryEmailTransaction(
      organizationId,
      deliveryId,
      requestId
    );

    return retried.response;
  }

  @Transactional()
  async retryEmailTransaction(
    organizationId: string,
    deliveryId: string,
    requestId: string
  ): Promise<{
    response: DriverRequestActionResponseInput;
    dispatchId: string;
  }> {
    const delivery = await this.deliveriesRepository.findByIdForUpdate(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    if (!isDeliveryOpen(delivery.status)) {
      throw new PendingDriverRequestRequiredException();
    }

    const request = await this.driverRequestsRepository.findActiveById(
      deliveryId,
      requestId
    );

    if (
      !request ||
      !isPendingRequest(request) ||
      isRequestExpired(request.expiresAt, new Date())
    ) {
      throw new PendingDriverRequestRequiredException();
    }

    const latest = await this.emailDispatchRepository.latest(request.id);

    if (!hasFailedEmailDispatch(latest?.status)) {
      throw new FailedEmailDispatchRequiredException();
    }

    return this.queueEmailDispatch(deliveryId, request);
  }

  /**
   * Records a queued invitation email, its timeline entry and the outbox
   * message that queues the send after commit; the caller's transaction owns
   * all three.
   */
  private async queueEmailDispatch(deliveryId: string, request: DriverRequest) {
    const dispatch = await this.emailDispatchRepository.create(request.id);

    await this.outbox.add(OUTBOX_TOPICS.requestEmailQueued, deliveryId, {
      version: 1,
      dispatchId: dispatch.id,
    });

    await this.activityWriter.append({
      id: dispatchActivityId(dispatch.id, RequestEmailDispatchStatus.Queued),
      deliveryId,
      occurredAt: dispatch.createdAt,
      actorId: null,
      details: {
        kind: DeliveryActivityKind.EmailDispatch,
        requestId: request.id,
        status: RequestEmailDispatchStatus.Queued,
        failureSummary: null,
      },
    });

    return {
      response: {
        request: {
          id: request.id,
          email: request.email,
          state: request.state,
          emailStatus: dispatch.status,
        },
      },
      dispatchId: dispatch.id,
    };
  }
}
