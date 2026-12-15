import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import type { DeliveryMessageSenderRole } from "@roadvant/shared/delivery-messages";

import type { Delivery } from "@/core/database/schemas";
import { OrganizationLockService } from "@/core/organization-lock/organization-lock.service";
import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import { DriverAssignmentNotFoundException } from "../driver-requests/driver-requests.exceptions";
import {
  DeliveryChatClosedException,
  DeliveryMessageInsertReturnedNoRowError,
  DeliveryMessageNotFoundException,
  DeliveryMessagesCursorInvalidException,
} from "./delivery-messages.exceptions";
import { canDriverReadThread, isThreadOpen } from "./delivery-messages.policy";
import { DeliveryMessagesRepository } from "./delivery-messages.repository";
import type { ThreadCounterpart } from "./delivery-messages.repository";
import { encodeDeliveryMessagesCursor } from "./dto/delivery-messages.dto";
import type {
  DeliveryMessagesQuery,
  SendDeliveryMessage,
} from "./dto/delivery-messages.dto";

type Thread = {
  organizationId: string;
  deliveryId: string;
  status: Delivery["status"];
};

type BrokerThread = NonNullable<
  Awaited<ReturnType<DeliveryMessagesRepository["findBrokerThread"]>>
>;

type Participant = { userId: string; role: DeliveryMessageSenderRole };

type ThreadMessage = Awaited<
  ReturnType<DeliveryMessagesRepository["listPage"]>
>[number];

/**
 * The chat thread of one delivery between the broker's team and the driver
 * who holds its accepted request. Broker access is the organization's
 * `delivery:read` (proven by the controller) plus organization scope; driver
 * access is the same assignment rule as driver proof, so a revoked or
 * replaced driver loses the thread at once while their successor reads its
 * whole history; the driver a cancellation released keeps reading it.
 * Completed and cancelled deliveries are read-only.
 */
@Injectable()
export class DeliveryMessagesService {
  constructor(
    private readonly messages: DeliveryMessagesRepository,
    private readonly organizationLock: OrganizationLockService,
    private readonly outbox: OutboxWriter
  ) {}

  async listForBroker(
    organizationId: string,
    userId: string,
    deliveryId: string,
    query: DeliveryMessagesQuery
  ) {
    const thread = await this.requireBrokerThread(organizationId, deliveryId, {
      lock: false,
    });

    return this.listThread(
      thread,
      userId,
      {
        role: "driver",
        userId: thread.currentDriverId,
      },
      query
    );
  }

  /** Locks the delivery so a send cannot land after completion or cancellation. */
  @Transactional()
  async sendAsBroker(
    organizationId: string,
    userId: string,
    deliveryId: string,
    input: SendDeliveryMessage
  ) {
    const thread = await this.requireBrokerThread(organizationId, deliveryId, {
      lock: true,
    });

    const message = await this.send(
      thread,
      { userId, role: "broker" },
      input.body
    );

    await this.recordMessageForDriver(thread, userId, message.createdAt);

    return message;
  }

  /**
   * Records the message for the driver holding the delivery; nobody holds it
   * before acceptance. Notifications tell them (with a push) after commit.
   */
  private async recordMessageForDriver(
    thread: BrokerThread,
    senderId: string,
    sentAt: Date
  ) {
    if (!thread.currentRequestId) {
      return;
    }

    await this.outbox.add(OUTBOX_TOPICS.brokerMessageSent, thread.deliveryId, {
      version: 1,
      deliveryId: thread.deliveryId,
      requestId: thread.currentRequestId,
      actorId: senderId,
      sentAt: sentAt.toISOString(),
    });
  }

  async markReadAsBroker(
    organizationId: string,
    userId: string,
    deliveryId: string,
    messageId: string
  ) {
    const thread = await this.requireBrokerThread(organizationId, deliveryId, {
      lock: false,
    });

    await this.markRead(thread, { userId, role: "broker" }, messageId);
  }

  async brokerUnreadCounts(
    organizationId: string,
    userId: string,
    scope: CustomerScope
  ) {
    return {
      data: await this.messages.countBrokerUnread(
        organizationId,
        userId,
        scope
      ),
    };
  }

  async listForDriver(
    driverId: string,
    requestId: string,
    query: DeliveryMessagesQuery
  ) {
    const thread = await this.requireDriverThread(driverId, requestId, {
      lock: false,
    });

    return this.listThread(thread, driverId, { role: "broker" }, query);
  }

  /** Locks the delivery so a send cannot outlive the driver's access. */
  @Transactional()
  async sendAsDriver(
    driverId: string,
    requestId: string,
    input: SendDeliveryMessage
  ) {
    const thread = await this.requireDriverThread(driverId, requestId, {
      lock: true,
    });

    // Drivers keep reading while the organization awaits deletion, not writing.
    await this.organizationLock.assertWritable(thread.organizationId);

    return this.send(thread, { userId: driverId, role: "driver" }, input.body);
  }

  async markReadAsDriver(
    driverId: string,
    requestId: string,
    messageId: string
  ) {
    const thread = await this.requireDriverThread(driverId, requestId, {
      lock: false,
    });

    await this.markRead(
      thread,
      { userId: driverId, role: "driver" },
      messageId
    );
  }

  async driverUnreadCounts(driverId: string) {
    return { data: await this.messages.countDriverUnread(driverId) };
  }

  private async requireBrokerThread(
    organizationId: string,
    deliveryId: string,
    options: { lock: boolean }
  ) {
    const thread = await this.messages.findBrokerThread(
      organizationId,
      deliveryId,
      options
    );

    if (!thread) {
      throw new DeliveryNotFoundException();
    }

    return thread;
  }

  private async requireDriverThread(
    driverId: string,
    requestId: string,
    options: { lock: boolean }
  ) {
    const found = await this.messages.findDriverThread(requestId, options);

    if (
      !(
        found &&
        canDriverReadThread(driverId, {
          requestId: found.requestId,
          assignment: found.assignment,
          delivery: {
            status: found.thread.status,
            cancelledAssignmentId: found.cancelledAssignmentId,
          },
        })
      )
    ) {
      throw new DriverAssignmentNotFoundException();
    }

    return found.thread;
  }

  private async listThread(
    thread: Thread,
    viewerId: string,
    counterpart: ThreadCounterpart,
    { cursor, limit }: DeliveryMessagesQuery
  ) {
    if (cursor && !(await this.messages.findMessage(thread, cursor.id))) {
      throw new DeliveryMessagesCursorInvalidException();
    }

    const [rows, seenMessageId, context] = await Promise.all([
      this.messages.listPage(thread, {
        beforeId: cursor?.id,
        limit: limit + 1,
      }),
      this.messages.findSeenMessageId(thread, viewerId, counterpart),
      this.messages.findThreadContext(thread),
    ]);

    // The thread was found a moment ago; deliveries are never deleted.
    if (!context) {
      throw new DeliveryNotFoundException();
    }

    const page = rows.slice(0, limit);
    const oldest = page.at(-1);

    return {
      data: page.map((message) => toViewerMessage(message, viewerId)),
      nextCursor:
        rows.length > limit && oldest
          ? encodeDeliveryMessagesCursor({ id: oldest.id })
          : null,
      canSend: isThreadOpen(thread.status),
      seenMessageId,
      context,
    };
  }

  /** Sending also marks the thread read up to the sender's own message. */
  private async send(thread: Thread, sender: Participant, body: string) {
    if (!isThreadOpen(thread.status)) {
      throw new DeliveryChatClosedException();
    }

    const inserted = await this.messages.insert({
      organizationId: thread.organizationId,
      deliveryId: thread.deliveryId,
      senderId: sender.userId,
      senderRole: sender.role,
      body,
    });

    const message =
      inserted && (await this.messages.findMessage(thread, inserted.id));

    if (!message) {
      throw new DeliveryMessageInsertReturnedNoRowError();
    }

    await this.messages.advanceReadMarker(thread, sender, message.id);

    return toViewerMessage(message, sender.userId);
  }

  /** Allowed on read-only threads too, so their unread badges can clear. */
  private async markRead(
    thread: Thread,
    reader: Participant,
    messageId: string
  ) {
    const message = await this.messages.findMessage(thread, messageId);

    if (!message) {
      throw new DeliveryMessageNotFoundException();
    }

    await this.messages.advanceReadMarker(thread, reader, message.id);
  }
}

function toViewerMessage(message: ThreadMessage, viewerId: string) {
  return { ...message, sentByMe: message.sender.id === viewerId };
}
