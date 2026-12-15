import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import type { DeliveryMessageSenderRole } from "@roadvant/shared/delivery-messages";
import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryMessageReads,
  deliveryMessages,
  driverRequests,
  organizations,
  users,
} from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";

import { OPEN_THREAD_STATUSES } from "./delivery-messages.policy";

type ThreadScope = { organizationId: string; deliveryId: string };

/**
 * Whose read markers count as "the other side": the delivery's current
 * driver (none without an accepted request), or anyone on the broker's team.
 */
export type ThreadCounterpart =
  | { role: "driver"; userId: string | null }
  | { role: "broker" };

const MESSAGE_COLUMNS = {
  id: deliveryMessages.id,
  body: deliveryMessages.body,
  senderRole: deliveryMessages.senderRole,
  sender: { id: users.id, name: users.name },
  createdAt: deliveryMessages.createdAt,
};

const THREAD_COLUMNS = {
  organizationId: deliveries.organizationId,
  deliveryId: deliveries.id,
  status: deliveries.status,
};

const lastRead = alias(deliveryMessages, "last_read");

/**
 * The thread position `(created_at, id)` of a stored message, compared in SQL
 * by id: a JavaScript `Date` would drop the column's microseconds.
 */
function positionOf(messageId: SQL) {
  return sql`(SELECT p.created_at, p.id FROM ${deliveryMessages} p WHERE p.id = ${messageId})`;
}

const messagePosition = sql`(${deliveryMessages.createdAt}, ${deliveryMessages.id})`;

/** Whether the message comes after the reader's marker, or they have none. */
const unreadSinceMarker = sql`(${lastRead.id} IS NULL OR ${messagePosition} > (${lastRead.createdAt}, ${lastRead.id}))`;

/**
 * Every query of the delivery chat slice; it writes only the message and
 * read-marker tables. Broker lookups are scoped by organization; driver
 * lookups start from the driver's assignment.
 */
@Injectable()
export class DeliveryMessagesRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * The organization's delivery with the driver who holds its accepted
   * request. `lock` takes a share lock so a send cannot interleave with a
   * lifecycle write (completion, cancellation, revocation), which locks the
   * delivery for update.
   */
  async findBrokerThread(
    organizationId: string,
    deliveryId: string,
    { lock }: { lock: boolean }
  ) {
    const query = this.txHost.tx
      .select({
        ...THREAD_COLUMNS,
        loadNumber: deliveries.loadNumber,
        currentDriverId: driverRequests.matchedUserId,
        currentRequestId: driverRequests.id,
        currentRequestEmail: driverRequests.email,
      })
      .from(deliveries)
      .leftJoin(
        driverRequests,
        and(
          eq(driverRequests.deliveryId, deliveries.id),
          eq(driverRequests.state, "accepted")
        )
      )
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, deliveryId)
        )
      )
      .limit(1);

    const [row] = await (lock ? query.for("share", { of: deliveries }) : query);

    return row;
  }

  /**
   * The assignment and its delivery, for the driver access check. `lock`
   * share-locks only the delivery: every assignment change (revoke, release,
   * reassign) runs under the delivery's update lock, and locking the request
   * row too could deadlock against that lock order.
   */
  async findDriverThread(requestId: string, { lock }: { lock: boolean }) {
    const query = this.txHost.tx
      .select({
        requestId: driverRequests.id,
        assignment: {
          state: driverRequests.state,
          matchedUserId: driverRequests.matchedUserId,
        },
        thread: THREAD_COLUMNS,
        cancelledAssignmentId: deliveries.cancelledAssignmentId,
      })
      .from(driverRequests)
      .innerJoin(deliveries, eq(deliveries.id, driverRequests.deliveryId))
      .where(eq(driverRequests.id, requestId))
      .limit(1);

    const [row] = await (lock ? query.for("share", { of: deliveries }) : query);

    return row;
  }

  /**
   * What a chat header names: the load, the broker's organization and the
   * driver who holds the accepted request (none after a cancellation or
   * before anyone accepts).
   */
  async findThreadContext({ organizationId, deliveryId }: ThreadScope) {
    const [row] = await this.txHost.tx
      .select({
        loadNumber: deliveries.loadNumber,
        organizationName: organizations.name,
        driverName: users.name,
      })
      .from(deliveries)
      .innerJoin(organizations, eq(organizations.id, deliveries.organizationId))
      .leftJoin(
        driverRequests,
        and(
          eq(driverRequests.deliveryId, deliveries.id),
          eq(driverRequests.state, "accepted")
        )
      )
      .leftJoin(users, eq(users.id, driverRequests.matchedUserId))
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, deliveryId)
        )
      )
      .limit(1);

    return row;
  }

  /** Newest first, strictly older than the message `beforeId` when given. */
  listPage(
    { organizationId, deliveryId }: ThreadScope,
    { beforeId, limit }: { beforeId?: string; limit: number }
  ) {
    return this.txHost.tx
      .select(MESSAGE_COLUMNS)
      .from(deliveryMessages)
      .innerJoin(users, eq(users.id, deliveryMessages.senderId))
      .where(
        and(
          eq(deliveryMessages.organizationId, organizationId),
          eq(deliveryMessages.deliveryId, deliveryId),
          beforeId
            ? sql`${messagePosition} < ${positionOf(sql`${beforeId}::uuid`)}`
            : undefined
        )
      )
      .orderBy(desc(deliveryMessages.createdAt), desc(deliveryMessages.id))
      .limit(limit);
  }

  async insert(message: typeof deliveryMessages.$inferInsert) {
    const [inserted] = await this.txHost.tx
      .insert(deliveryMessages)
      .values(message)
      .returning({ id: deliveryMessages.id });

    return inserted;
  }

  async findMessage({ organizationId, deliveryId }: ThreadScope, id: string) {
    const [row] = await this.txHost.tx
      .select(MESSAGE_COLUMNS)
      .from(deliveryMessages)
      .innerJoin(users, eq(users.id, deliveryMessages.senderId))
      .where(
        and(
          eq(deliveryMessages.organizationId, organizationId),
          eq(deliveryMessages.deliveryId, deliveryId),
          eq(deliveryMessages.id, id)
        )
      )
      .limit(1);

    return row;
  }

  /**
   * Move the reader's marker to `messageId`, never backwards: a stale poll
   * that marks an older message keeps the newer marker.
   */
  async advanceReadMarker(
    { organizationId, deliveryId }: ThreadScope,
    reader: { userId: string; role: DeliveryMessageSenderRole },
    messageId: string
  ) {
    await this.txHost.tx
      .insert(deliveryMessageReads)
      .values({
        organizationId,
        deliveryId,
        userId: reader.userId,
        role: reader.role,
        lastReadMessageId: messageId,
      })
      .onConflictDoUpdate({
        target: [deliveryMessageReads.deliveryId, deliveryMessageReads.userId],
        set: {
          role: reader.role,
          lastReadMessageId: messageId,
          updatedAt: sql`now()`,
        },
        setWhere: sql`(
          SELECT (marker.created_at, marker.id) < ${positionOf(sql`${messageId}::uuid`)}
          FROM ${deliveryMessages} marker
          WHERE marker.id = ${deliveryMessageReads.lastReadMessageId}
        )`,
      });
  }

  /**
   * The newest message `viewerId` sent that the counterpart has read: the
   * furthest marker on that side bounds it.
   */
  async findSeenMessageId(
    { organizationId, deliveryId }: ThreadScope,
    viewerId: string,
    counterpart: ThreadCounterpart
  ) {
    if (counterpart.role === "driver" && !counterpart.userId) {
      return null;
    }

    const furthestRead = this.txHost.tx
      .select({ createdAt: lastRead.createdAt, id: lastRead.id })
      .from(deliveryMessageReads)
      .innerJoin(
        lastRead,
        eq(lastRead.id, deliveryMessageReads.lastReadMessageId)
      )
      .where(
        and(
          eq(deliveryMessageReads.organizationId, organizationId),
          eq(deliveryMessageReads.deliveryId, deliveryId),
          eq(deliveryMessageReads.role, counterpart.role),
          counterpart.role === "driver" && counterpart.userId
            ? eq(deliveryMessageReads.userId, counterpart.userId)
            : undefined
        )
      )
      .orderBy(desc(lastRead.createdAt), desc(lastRead.id))
      .limit(1);

    const [seen] = await this.txHost.tx
      .select({ id: deliveryMessages.id })
      .from(deliveryMessages)
      .where(
        and(
          eq(deliveryMessages.organizationId, organizationId),
          eq(deliveryMessages.deliveryId, deliveryId),
          eq(deliveryMessages.senderId, viewerId),
          sql`${messagePosition} <= (${furthestRead})`
        )
      )
      .orderBy(desc(deliveryMessages.createdAt), desc(deliveryMessages.id))
      .limit(1);

    return seen?.id ?? null;
  }

  /** Driver messages the user has not read, per open delivery of the organization. */
  countBrokerUnread(
    organizationId: string,
    userId: string,
    scope: CustomerScope
  ) {
    return this.txHost.tx
      .select({ deliveryId: deliveries.id, unreadCount: count() })
      .from(deliveries)
      .innerJoin(
        deliveryMessages,
        and(
          eq(deliveryMessages.deliveryId, deliveries.id),
          eq(deliveryMessages.senderRole, "driver")
        )
      )
      .leftJoin(
        deliveryMessageReads,
        and(
          eq(deliveryMessageReads.deliveryId, deliveries.id),
          eq(deliveryMessageReads.userId, userId)
        )
      )
      .leftJoin(
        lastRead,
        eq(lastRead.id, deliveryMessageReads.lastReadMessageId)
      )
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          customerInScope(scope, deliveries.customerId),
          inArray(deliveries.status, OPEN_THREAD_STATUSES),
          unreadSinceMarker
        )
      )
      .groupBy(deliveries.id);
  }

  /** Broker messages the driver has not read, per assignment they hold on an open delivery. */
  countDriverUnread(driverId: string) {
    return this.txHost.tx
      .select({
        requestId: driverRequests.id,
        deliveryId: deliveries.id,
        unreadCount: count(),
      })
      .from(driverRequests)
      .innerJoin(deliveries, eq(deliveries.id, driverRequests.deliveryId))
      .innerJoin(
        deliveryMessages,
        and(
          eq(deliveryMessages.deliveryId, deliveries.id),
          eq(deliveryMessages.senderRole, "broker")
        )
      )
      .leftJoin(
        deliveryMessageReads,
        and(
          eq(deliveryMessageReads.deliveryId, deliveries.id),
          eq(deliveryMessageReads.userId, driverId)
        )
      )
      .leftJoin(
        lastRead,
        eq(lastRead.id, deliveryMessageReads.lastReadMessageId)
      )
      .where(
        and(
          eq(driverRequests.state, "accepted"),
          eq(driverRequests.matchedUserId, driverId),
          inArray(deliveries.status, OPEN_THREAD_STATUSES),
          unreadSinceMarker
        )
      )
      .groupBy(driverRequests.id, deliveries.id);
  }
}
