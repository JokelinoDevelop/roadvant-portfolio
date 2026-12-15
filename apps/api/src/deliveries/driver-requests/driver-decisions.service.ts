import { Injectable } from "@nestjs/common";

import { normalizeEmail } from "@/common/utils/email";
import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";

import { requestActivityId } from "../activity/activity-event";
import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import {
  DeliveryActivityKind,
  DeliveryStatus,
  DriverRequestState,
} from "../delivery.enums";
import { DeliveriesRepository } from "../delivery/deliveries.repository";
import { DeliveryTransactionsService } from "../delivery/delivery-transactions.service";
import { isRequestExpired } from "../delivery/delivery.policy";
import { RequestEmailOutcomeService } from "../email/request-email-outcome.service";
import {
  DriverRequestExpiredException,
  DriverRequestNotFoundException,
  DriverRequestNoLongerPendingException,
  DeliveryNoLongerAwaitingDriverException,
  DeliveryStateChangedException,
} from "./driver-requests.exceptions";
import { DriverRequestsRepository } from "./driver-requests.repository";

@Injectable()
export class DriverDecisionsService {
  constructor(
    private readonly driverRequestsRepository: DriverRequestsRepository,
    private readonly deliveriesRepository: DeliveriesRepository,
    private readonly emailOutcomeService: RequestEmailOutcomeService,
    private readonly activityWriter: ActivityWriterRepository,
    private readonly transactions: DeliveryTransactionsService,
    private readonly outbox: OutboxWriter
  ) {}

  accept(userId: string, verifiedEmail: string | null, requestId: string) {
    return this.recordDecision(
      userId,
      verifiedEmail,
      requestId,
      DriverRequestState.Accepted
    );
  }

  decline(userId: string, verifiedEmail: string | null, requestId: string) {
    return this.recordDecision(
      userId,
      verifiedEmail,
      requestId,
      DriverRequestState.Declined
    );
  }

  private async recordDecision(
    userId: string,
    verifiedEmail: string | null,
    requestId: string,
    decision:
      | typeof DriverRequestState.Accepted
      | typeof DriverRequestState.Declined
  ) {
    const authorized = await this.driverRequestsRepository.findForDecision(
      requestId,
      userId,
      verifiedEmail
    );

    if (!authorized) {
      throw new DriverRequestNotFoundException();
    }

    if (authorized.request.state !== DriverRequestState.Pending) {
      throw new DriverRequestNoLongerPendingException();
    }

    if (
      !verifiedEmail ||
      normalizeEmail(authorized.request.email) !== normalizeEmail(verifiedEmail)
    ) {
      throw new DriverRequestNotFoundException();
    }

    return this.transactions.withLockedDelivery(
      authorized.delivery.id,
      [userId],
      async () => {
        const locked = await this.deliveriesRepository.findByIdForUpdate(
          authorized.delivery.organizationId,
          authorized.delivery.id
        );

        if (!locked) {
          throw new DriverRequestNotFoundException();
        }

        const latest = await this.driverRequestsRepository.findById(requestId);

        if (
          !latest ||
          latest.request.state !== DriverRequestState.Pending ||
          normalizeEmail(latest.request.email) !== normalizeEmail(verifiedEmail)
        ) {
          throw new DriverRequestNoLongerPendingException();
        }

        if (latest.delivery.status !== DeliveryStatus.AwaitingDriver) {
          throw new DeliveryNoLongerAwaitingDriverException();
        }

        const occurredAt = new Date();

        if (isRequestExpired(latest.request.expiresAt, occurredAt)) {
          throw new DriverRequestExpiredException();
        }

        await this.driverRequestsRepository.updateDriverDecision(
          requestId,
          userId,
          decision,
          occurredAt
        );

        await this.activityWriter.append({
          id: requestActivityId(requestId, decision),
          deliveryId: locked.id,
          occurredAt,
          actorId: userId,
          details: {
            kind: DeliveryActivityKind.DriverRequest,
            requestId,
            email: latest.request.email,
            action: decision,
          },
        });

        // Notifications decide who is told, after commit.
        await this.outbox.add(
          decision === DriverRequestState.Accepted
            ? OUTBOX_TOPICS.driverRequestAccepted
            : OUTBOX_TOPICS.driverRequestDeclined,
          locked.id,
          { version: 1, deliveryId: locked.id, requestId, actorId: userId }
        );

        if (decision === DriverRequestState.Declined) {
          await this.emailOutcomeService.suppressQueued(requestId);
        }

        const updated =
          await this.driverRequestsRepository.updateDeliveryForDriver(
            locked.id,
            decision === DriverRequestState.Accepted
              ? DeliveryStatus.Active
              : DeliveryStatus.AwaitingDriver
          );

        if (!updated) {
          throw new DeliveryStateChangedException();
        }

        return { state: decision };
      }
    );
  }
}
