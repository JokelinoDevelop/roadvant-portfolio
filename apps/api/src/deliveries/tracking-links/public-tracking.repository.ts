import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryCustomerNotices,
  deliveryStops,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  organizations,
} from "@/core/database/schemas";

import { projectedEtaAt } from "../delivery/delivery-eta.sql";
import type { PublicTrackingSnapshot } from "./public-tracking.mapper";

/** Reads the raw facts behind a public tracking page; the mapper filters them. */
@Injectable()
export class PublicTrackingRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async load(deliveryId: string): Promise<PublicTrackingSnapshot | null> {
    const [delivery] = await this.txHost.tx
      .select({
        organizationName: organizations.name,
        contactPhone: organizations.contactPhone,
        contactEmail: organizations.contactEmail,
        customerReference: deliveries.customerReference,
        status: deliveries.status,
      })
      .from(deliveries)
      .innerJoin(organizations, eq(organizations.id, deliveries.organizationId))
      .where(eq(deliveries.id, deliveryId))
      .limit(1);

    if (!delivery) {
      return null;
    }

    const [stops, latestPoint] = await Promise.all([
      this.currentStops(deliveryId),
      this.latestOpenSessionPoint(deliveryId),
    ]);

    const nextStop = stops.find((stop) => !stop.departedAt);

    const [liveEtaAt, toldEtaAt] = nextStop
      ? await Promise.all([
          this.liveEta(deliveryId, nextStop),
          this.toldEta(deliveryId, nextStop.id),
        ])
      : [null, null];

    return { ...delivery, stops, latestPoint, liveEtaAt, toldEtaAt };
  }

  /** The open session's estimate for the next stop, by the detail's rules. */
  private async liveEta(
    deliveryId: string,
    nextStop: {
      id: string;
      arrivedAt: Date | null;
      latitude: number | null;
      longitude: number | null;
    }
  ) {
    const [session] = await this.txHost.tx
      .select({
        etaAt: projectedEtaAt(deliveryTrackingSessions, {
          id: sql`${nextStop.id}::uuid`,
          arrivedAt: sql`${nextStop.arrivedAt}::timestamptz`,
          latitude: sql`${nextStop.latitude}::double precision`,
          longitude: sql`${nextStop.longitude}::double precision`,
        }),
      })
      .from(deliveryTrackingSessions)
      .where(
        and(
          eq(deliveryTrackingSessions.deliveryId, deliveryId),
          isNull(deliveryTrackingSessions.endedAt)
        )
      )
      .orderBy(desc(deliveryTrackingSessions.serverStartedAt))
      .limit(1);

    return session?.etaAt ?? null;
  }

  /** The estimate in the latest delay notice about this stop. */
  private async toldEta(deliveryId: string, stopId: string) {
    const [notice] = await this.txHost.tx
      .select({ etaAt: deliveryCustomerNotices.etaAt })
      .from(deliveryCustomerNotices)
      .where(
        and(
          eq(deliveryCustomerNotices.deliveryId, deliveryId),
          eq(deliveryCustomerNotices.stopId, stopId)
        )
      )
      .orderBy(desc(deliveryCustomerNotices.sentAt))
      .limit(1);

    return notice?.etaAt ?? null;
  }

  private currentStops(deliveryId: string) {
    return this.txHost.tx
      .select({
        id: deliveryStops.id,
        type: deliveryStops.type,
        city: deliveryStops.city,
        region: deliveryStops.region,
        timeZone: deliveryStops.timeZone,
        appointmentStart: deliveryStops.appointmentStart,
        appointmentEnd: deliveryStops.appointmentEnd,
        arrivedAt: deliveryStops.arrivedAt,
        departedAt: deliveryStops.departedAt,
        latitude: deliveryStops.latitude,
        longitude: deliveryStops.longitude,
      })
      .from(deliveryStops)
      .where(
        and(
          eq(deliveryStops.deliveryId, deliveryId),
          isNull(deliveryStops.archivedAt)
        )
      )
      .orderBy(asc(deliveryStops.position));
  }

  private async latestOpenSessionPoint(deliveryId: string) {
    const [point] = await this.txHost.tx
      .select({
        latitude: deliveryTrackingPoints.latitude,
        longitude: deliveryTrackingPoints.longitude,
        capturedAt: deliveryTrackingPoints.capturedAt,
      })
      .from(deliveryTrackingPoints)
      .innerJoin(
        deliveryTrackingSessions,
        eq(deliveryTrackingSessions.id, deliveryTrackingPoints.sessionId)
      )
      .where(
        and(
          eq(deliveryTrackingSessions.deliveryId, deliveryId),
          isNull(deliveryTrackingSessions.endedAt)
        )
      )
      .orderBy(desc(deliveryTrackingPoints.capturedAt))
      .limit(1);

    return point ?? null;
  }
}
