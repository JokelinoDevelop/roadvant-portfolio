import { Injectable } from "@nestjs/common";

import type { Delivery } from "@/core/database/schemas";
import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";

import { requestActivityId } from "../activity/activity-event";
import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DeliveryActivityKind, DriverRequestAction } from "../delivery.enums";
import { RequestEmailOutcomeService } from "../email/request-email-outcome.service";
import { TrackingClosureService } from "../tracking/tracking-closure.service";
import { DriverRequestsRepository } from "./driver-requests.repository";
import { DriverRequest } from "./driver-requests.types";

@Injectable()
export class DriverRequestRevocationService {
  constructor(
    private readonly driverRequestsRepository: DriverRequestsRepository,
    private readonly activityWriter: ActivityWriterRepository,
    private readonly emailOutcomeService: RequestEmailOutcomeService,
    private readonly closure: TrackingClosureService,
    private readonly outbox: OutboxWriter
  ) {}

  /**
   * Revokes the request in the caller's transaction and tells its driver.
   * Used when a broker revokes, resends, completes or cancels.
   */
  async revoke(
    request: DriverRequest,
    delivery: Pick<Delivery, "id" | "organizationId" | "loadNumber">,
    actorId: string
  ): Promise<void> {
    const deliveryId = delivery.id;
    const occurredAt = new Date();

    await this.closure.closeDelivery(
      deliveryId,
      "broker_action",
      actorId,
      occurredAt
    );

    await this.driverRequestsRepository.revoke(request.id, actorId, occurredAt);

    await this.activityWriter.append({
      id: requestActivityId(request.id, DriverRequestAction.Revoked),
      deliveryId,
      occurredAt,
      actorId,
      details: {
        kind: DeliveryActivityKind.DriverRequest,
        requestId: request.id,
        email: request.email,
        action: DriverRequestAction.Revoked,
      },
    });

    await this.emailOutcomeService.suppressQueued(request.id);

    // Notifications tell the driver (with a push) after commit.
    await this.outbox.add(OUTBOX_TOPICS.driverRequestWithdrawn, deliveryId, {
      version: 1,
      deliveryId,
      requestId: request.id,
      actorId,
    });
  }
}
