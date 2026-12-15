import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import type { z } from "zod";

import {
  OUTBOX_TOPICS,
  outboxPayloadSchemas,
} from "@/core/outbox/outbox-topics";
import type { DeliveryFactTopic } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";
import { stopLabelFor } from "@/deliveries/activity/activity-event";

import {
  approachingStopNotification,
  arrivalFarFromStopNotification,
  checkInAnsweredNotification,
  checkInUnansweredNotification,
  deliveryCompletedNotification,
  driverCheckInRequestedNotification,
  driverMessageReceivedNotification,
  driverRequestReceivedNotification,
  driverRequestWithdrawnNotification,
  driverStopsChangedNotification,
  proofUploadedNotification,
  requestDecisionNotification,
  stopArrivedNotification,
  zoneEnteredNotification,
  zoneExitedNotification,
} from "../notification-events";
import { NotificationWriter } from "../notification-writer.service";
import type {
  BrokerNotificationEvent,
  NotificationEvent,
} from "../notification.schema";
import { DeliveryEventContextRepository } from "./delivery-event-context.repository";
import { UnknownDeliveryEventError } from "./delivery-events.exceptions";

type FactPayload<T extends DeliveryFactTopic> = z.output<
  (typeof outboxPayloadSchemas)[T]
>;

type StopOccurrence = Parameters<typeof stopArrivedNotification>[0];

type StopFactTopic =
  | typeof OUTBOX_TOPICS.stopArrived
  | typeof OUTBOX_TOPICS.stopApproaching
  | typeof OUTBOX_TOPICS.arrivalFarFromStop
  | typeof OUTBOX_TOPICS.proofUploaded;

/** The broker notification each stop fact becomes. */
const STOP_NOTIFICATIONS = {
  [OUTBOX_TOPICS.stopArrived]: stopArrivedNotification,
  [OUTBOX_TOPICS.stopApproaching]: approachingStopNotification,
  [OUTBOX_TOPICS.arrivalFarFromStop]: arrivalFarFromStopNotification,
  [OUTBOX_TOPICS.proofUploaded]: proofUploadedNotification,
} satisfies Record<
  StopFactTopic,
  (occurrence: StopOccurrence) => BrokerNotificationEvent
>;

/**
 * Decides who is told about a delivery fact and writes the notifications.
 * Deliveries record facts (`core/outbox/outbox-topics.ts`); this runs after
 * they commit, about a second later, at least once. Writing the same fact
 * again is a no-op per recipient (the dedupe keys), and the outbox handler
 * records the message in the same transaction, so a fact notifies once.
 *
 * Organization notifications leave the actor out. Driver notifications go to
 * the request's driver and record a pending push, which
 * `delivery.pushes-pending` sends after this transaction commits.
 */
@Injectable()
export class DeliveryEventNotifications {
  constructor(
    private readonly context: DeliveryEventContextRepository,
    private readonly notifications: NotificationWriter,
    private readonly outbox: OutboxWriter
  ) {}

  /** Writes the notifications for one fact, in the caller's transaction or a new one. */
  @Transactional()
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- Stored JSON from the outbox; each branch parses it with the topic's schema.
  async notify(topic: string, payload: unknown) {
    switch (topic) {
      case OUTBOX_TOPICS.deliveryCompleted: {
        await this.deliveryCompleted(this.parse(topic, payload));

        return;
      }

      case OUTBOX_TOPICS.stopArrived:
      case OUTBOX_TOPICS.stopApproaching:
      case OUTBOX_TOPICS.arrivalFarFromStop:
      case OUTBOX_TOPICS.proofUploaded: {
        await this.stopFact(topic, this.parse(topic, payload));

        return;
      }

      case OUTBOX_TOPICS.zoneEntered:
      case OUTBOX_TOPICS.zoneExited: {
        await this.zoneFact(topic, this.parse(topic, payload));

        return;
      }

      case OUTBOX_TOPICS.driverRequestAccepted:
      case OUTBOX_TOPICS.driverRequestDeclined: {
        await this.requestDecided(topic, this.parse(topic, payload));

        return;
      }

      case OUTBOX_TOPICS.driverRequestSent:
      case OUTBOX_TOPICS.driverRequestWithdrawn: {
        await this.requestToDriver(topic, this.parse(topic, payload));

        return;
      }

      case OUTBOX_TOPICS.driverRequestStopsChanged: {
        const fact = this.parse(topic, payload);

        await this.toRequestDriver(fact, (loadNumber) =>
          driverStopsChangedNotification({
            requestId: fact.requestId,
            deliveryId: fact.deliveryId,
            loadNumber,
            changedAt: new Date(fact.changedAt),
          })
        );

        return;
      }

      case OUTBOX_TOPICS.brokerMessageSent: {
        const fact = this.parse(topic, payload);

        await this.toRequestDriver(fact, (loadNumber) =>
          driverMessageReceivedNotification({
            requestId: fact.requestId,
            deliveryId: fact.deliveryId,
            loadNumber,
            sentAt: new Date(fact.sentAt),
          })
        );

        return;
      }

      case OUTBOX_TOPICS.checkInRequested:
      case OUTBOX_TOPICS.checkInAnswered:
      case OUTBOX_TOPICS.checkInUnanswered: {
        await this.checkInFact(topic, this.parse(topic, payload));

        return;
      }

      default: {
        throw new UnknownDeliveryEventError(topic);
      }
    }
  }

  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- Parsed here, with the topic's schema.
  private parse<T extends DeliveryFactTopic>(topic: T, payload: unknown) {
    // SAFETY: each topic's schema parses to that topic's payload type; the
    // union of schemas loses the pairing that the lookup by `topic` keeps.
    return outboxPayloadSchemas[topic].parse(payload) as FactPayload<T>;
  }

  private async deliveryCompleted({
    deliveryId,
    actorId,
  }: FactPayload<typeof OUTBOX_TOPICS.deliveryCompleted>) {
    const delivery = await this.context.findDelivery(deliveryId);

    if (!delivery) {
      return;
    }

    await this.notifications.notifyOrganization(
      delivery.organizationId,
      deliveryCompletedNotification({
        deliveryId,
        loadNumber: delivery.loadNumber,
      }),
      actorId
    );
  }

  private async stopFact(
    topic: StopFactTopic,
    { deliveryId, stopId, actorId }: FactPayload<StopFactTopic>
  ) {
    const stop = await this.context.findStop(deliveryId, stopId);

    if (!stop) {
      return;
    }

    await this.notifications.notifyOrganization(
      stop.organizationId,
      STOP_NOTIFICATIONS[topic]({
        deliveryId,
        stopId,
        loadNumber: stop.loadNumber,
        stopLabel: stopLabelFor(stop),
      }),
      actorId
    );
  }

  private async zoneFact(
    topic: typeof OUTBOX_TOPICS.zoneEntered | typeof OUTBOX_TOPICS.zoneExited,
    {
      deliveryId,
      zoneId,
      visitId,
      actorId,
    }: FactPayload<typeof OUTBOX_TOPICS.zoneEntered>
  ) {
    const zone = await this.context.findZone(deliveryId, zoneId);

    if (!zone) {
      return;
    }

    const occurrence = {
      deliveryId,
      loadNumber: zone.loadNumber,
      zoneId,
      zoneName: zone.name,
      visitId,
    };

    await this.notifications.notifyOrganization(
      zone.organizationId,
      topic === OUTBOX_TOPICS.zoneEntered
        ? zoneEnteredNotification(occurrence)
        : zoneExitedNotification(occurrence),
      actorId
    );
  }

  private async requestDecided(
    topic:
      | typeof OUTBOX_TOPICS.driverRequestAccepted
      | typeof OUTBOX_TOPICS.driverRequestDeclined,
    {
      deliveryId,
      requestId,
      actorId,
    }: FactPayload<typeof OUTBOX_TOPICS.driverRequestAccepted>
  ) {
    const request = await this.context.findRequest(deliveryId, requestId);

    if (!request) {
      return;
    }

    await this.notifications.notifyOrganization(
      request.organizationId,
      requestDecisionNotification(
        topic === OUTBOX_TOPICS.driverRequestAccepted ? "accepted" : "declined",
        {
          requestId,
          deliveryId,
          loadNumber: request.loadNumber,
          driverEmail: request.email,
          driverName: request.driverName,
        }
      ),
      actorId
    );
  }

  private requestToDriver(
    topic:
      | typeof OUTBOX_TOPICS.driverRequestSent
      | typeof OUTBOX_TOPICS.driverRequestWithdrawn,
    fact: FactPayload<typeof OUTBOX_TOPICS.driverRequestSent>
  ) {
    return this.toRequestDriver(fact, (loadNumber) => {
      const occurrence = {
        requestId: fact.requestId,
        deliveryId: fact.deliveryId,
        loadNumber,
      };

      return topic === OUTBOX_TOPICS.driverRequestSent
        ? driverRequestReceivedNotification({
            ...occurrence,
            assigned: fact.assigned,
          })
        : driverRequestWithdrawnNotification(occurrence);
    });
  }

  private async checkInFact(
    topic:
      | typeof OUTBOX_TOPICS.checkInRequested
      | typeof OUTBOX_TOPICS.checkInAnswered
      | typeof OUTBOX_TOPICS.checkInUnanswered,
    {
      deliveryId,
      checkInId,
      actorId,
    }: FactPayload<typeof OUTBOX_TOPICS.checkInRequested>
  ) {
    const checkIn = await this.context.findCheckIn(deliveryId, checkInId);

    if (!checkIn) {
      return;
    }

    const occurrence = {
      checkInId,
      deliveryId,
      loadNumber: checkIn.loadNumber,
    };

    if (topic === OUTBOX_TOPICS.checkInRequested) {
      await this.writeForDriver(
        checkIn.organizationId,
        {
          email: checkIn.requestEmail,
          matchedUserId: checkIn.requestMatchedUserId,
        },
        deliveryId,
        driverCheckInRequestedNotification({
          ...occurrence,
          requestId: checkIn.requestId,
        })
      );

      return;
    }

    if (topic === OUTBOX_TOPICS.checkInUnanswered) {
      await this.notifications.notifyOrganization(
        checkIn.organizationId,
        checkInUnansweredNotification(occurrence),
        actorId
      );

      return;
    }

    // An answered fact always has its answer; the row's check constraint says so.
    if (checkIn.answer === null) {
      return;
    }

    await this.notifications.notifyOrganization(
      checkIn.organizationId,
      checkInAnsweredNotification({
        ...occurrence,
        answer: checkIn.answer,
        delayMinutes: checkIn.delayMinutes,
      }),
      actorId
    );
  }

  /** A driver notification about a request, built once its load number is known. */
  private async toRequestDriver(
    { deliveryId, requestId }: { deliveryId: string; requestId: string },
    build: (loadNumber: string) => NotificationEvent
  ) {
    const request = await this.context.findRequest(deliveryId, requestId);

    if (!request) {
      return;
    }

    await this.writeForDriver(
      request.organizationId,
      { email: request.email, matchedUserId: request.matchedUserId },
      deliveryId,
      build(request.loadNumber)
    );
  }

  private async writeForDriver(
    organizationId: string,
    request: { email: string; matchedUserId: string | null },
    deliveryId: string,
    event: NotificationEvent
  ) {
    await this.notifications.notifyRequestDriver(
      organizationId,
      request,
      event
    );

    // The push row is written; it is sent after this transaction commits.
    await this.outbox.add(OUTBOX_TOPICS.deliveryPushesPending, deliveryId, {
      version: 1,
      deliveryId,
    });
  }
}
