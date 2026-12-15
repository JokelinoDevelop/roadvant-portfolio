import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import type { RequestEmailDispatch } from "@/core/database/schemas";
import {
  carrierDrivers,
  deliveries,
  deliveryCheckIns,
  deliveryStops,
  driverRequests,
  requestEmailDispatches,
  rosterDrivers,
  users,
} from "@/core/database/schemas";

import { DriverRequestState } from "../delivery.enums";
import type { DeliveryListStop } from "./delivery-list-stops";
import { summarizeListStops } from "./delivery-list-stops";
import { isRequestExpired } from "./delivery.policy";

/**
 * Loads what each row of one list page needs beyond the delivery itself:
 * current request (with the driver's name once they accepted this or an
 * earlier request, the roster name its email matches, and email status), the
 * current stops in plan order, live tracking and the latest check-in. One
 * query per concern for
 * the whole page, never per row.
 */
@Injectable()
export class DeliveryListRowsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async describe(organizationId: string, deliveryIds: string[]) {
    const [requests, stops, tracking, checkIns] = await Promise.all([
      this.findCurrentRequests(organizationId, deliveryIds),
      this.findStops(deliveryIds),
      this.findTracking(deliveryIds),
      this.findLatestCheckIns(deliveryIds),
    ]);

    return (deliveryId: string) => {
      const deliveryStopRows = stops.get(deliveryId) ?? [];

      return {
        currentRequest: requests.get(deliveryId) ?? null,
        // The full stops stay for action eligibility; rows show the summary.
        stops: deliveryStopRows,
        ...summarizeListStops(deliveryStopRows),
        tracking: tracking.get(deliveryId) ?? null,
        latestCheckIn: checkIns.get(deliveryId) ?? null,
      };
    };
  }

  private async findCurrentRequests(
    organizationId: string,
    deliveryIds: string[]
  ) {
    const rows = await this.txHost.tx
      .select({
        deliveryId: driverRequests.deliveryId,
        id: driverRequests.id,
        email: driverRequests.email,
        state: driverRequests.state,
        expiresAt: driverRequests.expiresAt,
        // Accepted with nobody accepting: a dispatcher assigned the driver.
        assigned:
          sql<boolean>`${driverRequests.state} = 'accepted' and ${driverRequests.acceptedBy} is null`.mapWith(
            Boolean
          ),
        driverName: users.name,
        rosterDriverName: rosterDrivers.name,
        // The number to call: the accepting driver's verified one, else the
        // one saved for this email on the roster or with the load's carrier.
        driverPhone: sql<string | null>`coalesce(
          CASE WHEN ${users.phoneNumberVerified} THEN ${users.phoneNumber} END,
          ${rosterDrivers.phone},
          ${carrierDrivers.phone}
        )`,
      })
      .from(driverRequests)
      .innerJoin(deliveries, eq(deliveries.id, driverRequests.deliveryId))
      // The driver who accepted, or the account of one assigned directly.
      .leftJoin(
        users,
        eq(
          users.id,
          sql`coalesce(${driverRequests.acceptedBy}, ${driverRequests.matchedUserId})`
        )
      )
      .leftJoin(
        carrierDrivers,
        and(
          eq(carrierDrivers.carrierId, deliveries.carrierId),
          eq(carrierDrivers.email, sql`lower(${driverRequests.email})`),
          isNull(carrierDrivers.archivedAt)
        )
      )
      // Roster emails are stored lowercased and unique per organization, so
      // at most one entry matches; the organization's own roster only.
      .leftJoin(
        rosterDrivers,
        and(
          eq(rosterDrivers.organizationId, deliveries.organizationId),
          eq(rosterDrivers.email, sql`lower(${driverRequests.email})`)
        )
      )
      .where(
        and(
          inArray(driverRequests.deliveryId, deliveryIds),
          inArray(driverRequests.state, [
            DriverRequestState.Pending,
            DriverRequestState.Accepted,
          ])
        )
      );

    const [emailStatuses, earlierNames] = await Promise.all([
      this.findLatestEmailStatuses(rows.map((request) => request.id)),
      this.findEarlierDriverNames(
        organizationId,
        rows
          .filter(
            (request) =>
              request.state === DriverRequestState.Pending &&
              request.rosterDriverName === null
          )
          .map((request) => request.email.toLowerCase())
      ),
    ]);

    const now = new Date();

    return new Map(
      rows.map(({ expiresAt, driverName, ...request }) => [
        request.deliveryId,
        {
          ...request,
          emailStatus: emailStatuses.get(request.id) ?? null,
          driverName:
            request.state === DriverRequestState.Accepted
              ? driverName
              : (earlierNames.get(request.email.toLowerCase()) ?? null),
          expired:
            request.state === DriverRequestState.Pending &&
            isRequestExpired(expiresAt, now),
        },
      ])
    );
  }

  /**
   * The name behind an email the organization has worked with before: who
   * accepted its most recent earlier request to that address. An account's
   * name is never read for an email the driver has not answered to this
   * organization, so typing an address reveals nobody.
   */
  private async findEarlierDriverNames(
    organizationId: string,
    emails: string[]
  ) {
    if (emails.length === 0) {
      return new Map<string, string>();
    }

    const email = sql<string>`lower(${driverRequests.email})`;

    const rows = await this.txHost.tx
      .selectDistinctOn([email], { email, name: users.name })
      .from(driverRequests)
      .innerJoin(deliveries, eq(deliveries.id, driverRequests.deliveryId))
      .innerJoin(users, eq(users.id, driverRequests.acceptedBy))
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          inArray(email, emails)
        )
      )
      .orderBy(email, desc(driverRequests.acceptedAt));

    return new Map(rows.map((row) => [row.email, row.name]));
  }

  /** Each request's most recent email dispatch status. */
  private async findLatestEmailStatuses(requestIds: string[]) {
    if (requestIds.length === 0) {
      return new Map<string, RequestEmailDispatch["status"]>();
    }

    const rows = await this.txHost.tx
      .selectDistinctOn([requestEmailDispatches.requestId], {
        requestId: requestEmailDispatches.requestId,
        status: requestEmailDispatches.status,
      })
      .from(requestEmailDispatches)
      .where(inArray(requestEmailDispatches.requestId, requestIds))
      .orderBy(
        asc(requestEmailDispatches.requestId),
        desc(requestEmailDispatches.createdAt)
      );

    return new Map(rows.map((row) => [row.requestId, row.status]));
  }

  private async findStops(deliveryIds: string[]) {
    const rows = await this.txHost.tx
      .select({
        deliveryId: deliveryStops.deliveryId,
        id: deliveryStops.id,
        type: deliveryStops.type,
        locationName: deliveryStops.locationName,
        street: deliveryStops.street,
        city: deliveryStops.city,
        country: deliveryStops.country,
        region: deliveryStops.region,
        position: deliveryStops.position,
        appointmentStart: deliveryStops.appointmentStart,
        appointmentEnd: deliveryStops.appointmentEnd,
        timeZone: deliveryStops.timeZone,
        arrivedAt: deliveryStops.arrivedAt,
        departedAt: deliveryStops.departedAt,
      })
      .from(deliveryStops)
      .where(
        and(
          inArray(deliveryStops.deliveryId, deliveryIds),
          isNull(deliveryStops.archivedAt)
        )
      )
      .orderBy(asc(deliveryStops.deliveryId), asc(deliveryStops.position));

    const byDelivery = new Map<string, DeliveryListStop[]>();

    for (const { deliveryId, ...stop } of rows) {
      const list = byDelivery.get(deliveryId) ?? [];
      list.push(stop);
      byDelivery.set(deliveryId, list);
    }

    return byDelivery;
  }

  /** Each delivery's most recent check-in, by the delivery/requested index. */
  private async findLatestCheckIns(deliveryIds: string[]) {
    const rows = await this.txHost.tx
      .selectDistinctOn([deliveryCheckIns.deliveryId], {
        deliveryId: deliveryCheckIns.deliveryId,
        id: deliveryCheckIns.id,
        trigger: deliveryCheckIns.trigger,
        state: deliveryCheckIns.state,
        requestedAt: deliveryCheckIns.requestedAt,
        expiresAt: deliveryCheckIns.expiresAt,
        answeredAt: deliveryCheckIns.answeredAt,
        answer: deliveryCheckIns.answer,
        delayMinutes: deliveryCheckIns.delayMinutes,
        note: deliveryCheckIns.note,
      })
      .from(deliveryCheckIns)
      .where(inArray(deliveryCheckIns.deliveryId, deliveryIds))
      .orderBy(
        asc(deliveryCheckIns.deliveryId),
        desc(deliveryCheckIns.requestedAt)
      );

    return new Map(
      rows.map(({ deliveryId, ...checkIn }) => [deliveryId, checkIn])
    );
  }

  /**
   * The open session's latest point time (from the session/capture index).
   * Deliveries without an open session have no tracking.
   */
  private async findTracking(deliveryIds: string[]) {
    const rows = await this.txHost.tx.execute<{
      delivery_id: string;
      last_location_at: Date | string | null;
    }>(sql`
      SELECT DISTINCT ON (s.delivery_id)
        s.delivery_id,
        latest.captured_at AS last_location_at
      FROM delivery_tracking_sessions s
      LEFT JOIN LATERAL (
        SELECT p.captured_at
        FROM delivery_tracking_points p
        WHERE p.session_id = s.id
        ORDER BY p.captured_at DESC, p.id DESC
        LIMIT 1
      ) latest ON true
      WHERE s.ended_at IS NULL
        AND s.delivery_id IN (${sql.join(
          deliveryIds.map((id) => sql`${id}::uuid`),
          sql`, `
        )})
      ORDER BY s.delivery_id, s.server_started_at DESC
    `);

    return new Map(
      rows.rows.map((row) => [
        row.delivery_id,
        {
          lastLocationAt:
            row.last_location_at === null
              ? null
              : new Date(row.last_location_at),
        },
      ])
    );
  }
}
