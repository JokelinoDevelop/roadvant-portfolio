import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, desc, eq, gt, isNull, lte, max, ne, or, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryCheckIns,
  driverRequests,
  organizations,
} from "@/core/database/schemas";
import type {
  DeliveryCheckIn,
  DeliveryCheckInInsert,
} from "@/core/database/schemas";

/** What a broker sees of a check-in. */
const CHECK_IN_COLUMNS = {
  id: deliveryCheckIns.id,
  trigger: deliveryCheckIns.trigger,
  state: deliveryCheckIns.state,
  requestedAt: deliveryCheckIns.requestedAt,
  expiresAt: deliveryCheckIns.expiresAt,
  answeredAt: deliveryCheckIns.answeredAt,
  answer: deliveryCheckIns.answer,
  delayMinutes: deliveryCheckIns.delayMinutes,
  note: deliveryCheckIns.note,
};

/** An open check-in that still asks the current driver of an active load. */
const stillAsking = and(
  eq(deliveryCheckIns.state, "open"),
  eq(deliveries.status, "active"),
  eq(driverRequests.state, "accepted")
);

/**
 * Check-in rows. Writers hold the delivery lock (`withLockedDelivery`); the
 * partial unique index keeps one open check-in per delivery regardless.
 */
@Injectable()
export class DeliveryCheckInsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * The delivery and its accepted assignment, if any, scoped to the
   * organization when one is given.
   */
  async findDelivery(deliveryId: string, organizationId?: string) {
    const [row] = await this.txHost.tx
      .select({
        delivery: {
          id: deliveries.id,
          organizationId: deliveries.organizationId,
          loadNumber: deliveries.loadNumber,
          status: deliveries.status,
        },
        /** Awaiting deletion: read-only, so nothing is asked automatically. */
        organizationLocked:
          sql<boolean>`${organizations.deletionRequestedAt} IS NOT NULL`.mapWith(
            Boolean
          ),
        assignment: {
          id: driverRequests.id,
          email: driverRequests.email,
          matchedUserId: driverRequests.matchedUserId,
          startedAt: driverRequests.startedAt,
        },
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
      .where(
        and(
          eq(deliveries.id, deliveryId),
          organizationId
            ? eq(deliveries.organizationId, organizationId)
            : undefined
        )
      );

    return row;
  }

  async findOpen(deliveryId: string) {
    const [row] = await this.txHost.tx
      .select()
      .from(deliveryCheckIns)
      .where(
        and(
          eq(deliveryCheckIns.deliveryId, deliveryId),
          eq(deliveryCheckIns.state, "open")
        )
      );

    return row;
  }

  /** When the scan last asked on the delivery, and when a driver last answered. */
  async findHistory(deliveryId: string) {
    const [row] = await this.txHost.tx
      .select({
        lastAutomaticRequestedAt:
          sql<Date | null>`max(${deliveryCheckIns.requestedAt}) FILTER (WHERE ${deliveryCheckIns.trigger} <> 'manual')`.mapWith(
            deliveryCheckIns.requestedAt
          ),
        lastAnsweredAt: max(deliveryCheckIns.answeredAt).mapWith(
          deliveryCheckIns.answeredAt
        ),
      })
      .from(deliveryCheckIns)
      .where(eq(deliveryCheckIns.deliveryId, deliveryId));

    return {
      lastAutomaticRequestedAt: row?.lastAutomaticRequestedAt ?? null,
      lastAnsweredAt: row?.lastAnsweredAt ?? null,
    };
  }

  async insert(values: DeliveryCheckInInsert) {
    const [row] = await this.txHost.tx
      .insert(deliveryCheckIns)
      .values(values)
      .returning();

    return row;
  }

  /** Records the answer on a check-in that is still open. */
  async answer(
    id: string,
    answer: Pick<
      DeliveryCheckIn,
      | "answeredAt"
      | "answer"
      | "delayMinutes"
      | "note"
      | "answerLatitude"
      | "answerLongitude"
    >
  ) {
    const [row] = await this.txHost.tx
      .update(deliveryCheckIns)
      .set({ ...answer, state: "answered" })
      .where(
        and(eq(deliveryCheckIns.id, id), eq(deliveryCheckIns.state, "open"))
      )
      .returning();

    return row;
  }

  /** Ends a check-in that is still open without an answer. */
  async close(id: string, state: "expired" | "voided", closedAt: Date) {
    const [row] = await this.txHost.tx
      .update(deliveryCheckIns)
      .set({ state, closedAt })
      .where(
        and(eq(deliveryCheckIns.id, id), eq(deliveryCheckIns.state, "open"))
      )
      .returning();

    return row;
  }

  /**
   * Open check-ins that should end: past their reply window, or no longer
   * asking anyone because the load closed or the driver was released.
   * Organizations awaiting deletion are read-only and left alone.
   */
  findEnding(now: Date, limit: number) {
    return this.txHost.tx
      .select({
        id: deliveryCheckIns.id,
        deliveryId: deliveryCheckIns.deliveryId,
      })
      .from(deliveryCheckIns)
      .innerJoin(deliveries, eq(deliveries.id, deliveryCheckIns.deliveryId))
      .innerJoin(
        driverRequests,
        eq(driverRequests.id, deliveryCheckIns.requestId)
      )
      .innerJoin(
        organizations,
        eq(organizations.id, deliveryCheckIns.organizationId)
      )
      .where(
        and(
          eq(deliveryCheckIns.state, "open"),
          isNull(organizations.deletionRequestedAt),
          or(
            lte(deliveryCheckIns.expiresAt, now),
            ne(deliveries.status, "active"),
            ne(driverRequests.state, "accepted")
          )
        )
      )
      .orderBy(deliveryCheckIns.expiresAt)
      .limit(limit);
  }

  /** The check-in by id, with whether it still asks the current driver of an active load. */
  async findWithStanding(id: string) {
    const [row] = await this.txHost.tx
      .select({
        checkIn: deliveryCheckIns,
        loadNumber: deliveries.loadNumber,
        stillAsking: sql<boolean>`coalesce(${stillAsking}, false)`.mapWith(
          Boolean
        ),
      })
      .from(deliveryCheckIns)
      .innerJoin(deliveries, eq(deliveries.id, deliveryCheckIns.deliveryId))
      .innerJoin(
        driverRequests,
        eq(driverRequests.id, deliveryCheckIns.requestId)
      )
      .where(eq(deliveryCheckIns.id, id));

    return row;
  }

  /**
   * The open check-in on the driver's assignment, while it still asks them
   * and its reply window has not passed (the scan may not have closed it yet,
   * and never does in an organization awaiting deletion).
   */
  async findOpenForAssignment(requestId: string, now: Date) {
    const [row] = await this.txHost.tx
      .select(CHECK_IN_COLUMNS)
      .from(deliveryCheckIns)
      .innerJoin(deliveries, eq(deliveries.id, deliveryCheckIns.deliveryId))
      .innerJoin(
        driverRequests,
        eq(driverRequests.id, deliveryCheckIns.requestId)
      )
      .where(
        and(
          eq(deliveryCheckIns.requestId, requestId),
          stillAsking,
          gt(deliveryCheckIns.expiresAt, now)
        )
      );

    return row;
  }

  /** One check-in on the driver's assignment, in any state. */
  async findForAssignment(requestId: string, checkInId: string) {
    const [row] = await this.txHost.tx
      .select(CHECK_IN_COLUMNS)
      .from(deliveryCheckIns)
      .where(
        and(
          eq(deliveryCheckIns.id, checkInId),
          eq(deliveryCheckIns.requestId, requestId)
        )
      );

    return row;
  }

  /** The delivery's most recent check-in, for the detail page. */
  async findLatest(deliveryId: string) {
    const [row] = await this.txHost.tx
      .select(CHECK_IN_COLUMNS)
      .from(deliveryCheckIns)
      .where(eq(deliveryCheckIns.deliveryId, deliveryId))
      .orderBy(desc(deliveryCheckIns.requestedAt))
      .limit(1);

    return row ?? null;
  }
}
