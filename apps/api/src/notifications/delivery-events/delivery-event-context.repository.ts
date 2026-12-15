import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryCheckIns,
  deliveryStops,
  driverRequests,
  organizationZones,
} from "@/core/database/schemas";

import { requestDriverName } from "../request-driver-name.sql";

/**
 * Reads what a notification shows about a delivery fact. A fact carries ids
 * only; the load number, labels and recipients come from the rows as they are
 * when the notification is written. A row that no longer exists (its
 * organization was erased) leaves nothing to notify about: each read returns
 * null then.
 */
@Injectable()
export class DeliveryEventContextRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findDelivery(deliveryId: string) {
    const [delivery] = await this.txHost.tx
      .select({
        organizationId: deliveries.organizationId,
        loadNumber: deliveries.loadNumber,
      })
      .from(deliveries)
      .where(eq(deliveries.id, deliveryId));

    return delivery ?? null;
  }

  async findStop(deliveryId: string, stopId: string) {
    const [stop] = await this.txHost.tx
      .select({
        organizationId: deliveries.organizationId,
        loadNumber: deliveries.loadNumber,
        locationName: deliveryStops.locationName,
        position: deliveryStops.position,
      })
      .from(deliveryStops)
      .innerJoin(deliveries, eq(deliveries.id, deliveryStops.deliveryId))
      .where(
        and(
          eq(deliveryStops.id, stopId),
          eq(deliveryStops.deliveryId, deliveryId)
        )
      );

    return stop ?? null;
  }

  /** The request, its delivery, and who it was sent to (to find the driver). */
  async findRequest(deliveryId: string, requestId: string) {
    const [request] = await this.txHost.tx
      .select({
        organizationId: deliveries.organizationId,
        loadNumber: deliveries.loadNumber,
        email: driverRequests.email,
        driverName: requestDriverName(driverRequests.email),
        matchedUserId: driverRequests.matchedUserId,
      })
      .from(driverRequests)
      .innerJoin(deliveries, eq(deliveries.id, driverRequests.deliveryId))
      .where(
        and(
          eq(driverRequests.id, requestId),
          eq(driverRequests.deliveryId, deliveryId)
        )
      );

    return request ?? null;
  }

  /** The check-in, its delivery, and the request it was asked on. */
  async findCheckIn(deliveryId: string, checkInId: string) {
    const [checkIn] = await this.txHost.tx
      .select({
        organizationId: deliveries.organizationId,
        loadNumber: deliveries.loadNumber,
        requestId: deliveryCheckIns.requestId,
        answer: deliveryCheckIns.answer,
        delayMinutes: deliveryCheckIns.delayMinutes,
        requestEmail: driverRequests.email,
        requestMatchedUserId: driverRequests.matchedUserId,
      })
      .from(deliveryCheckIns)
      .innerJoin(deliveries, eq(deliveries.id, deliveryCheckIns.deliveryId))
      .innerJoin(
        driverRequests,
        eq(driverRequests.id, deliveryCheckIns.requestId)
      )
      .where(
        and(
          eq(deliveryCheckIns.id, checkInId),
          eq(deliveryCheckIns.deliveryId, deliveryId)
        )
      );

    return checkIn ?? null;
  }

  /** The zone's name, scoped to the delivery's organization. */
  async findZone(deliveryId: string, zoneId: string) {
    const [zone] = await this.txHost.tx
      .select({
        organizationId: deliveries.organizationId,
        loadNumber: deliveries.loadNumber,
        name: organizationZones.name,
      })
      .from(organizationZones)
      .innerJoin(
        deliveries,
        eq(deliveries.organizationId, organizationZones.organizationId)
      )
      .where(
        and(eq(organizationZones.id, zoneId), eq(deliveries.id, deliveryId))
      );

    return zone ?? null;
  }
}
