import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  carriers,
  customers,
  deliveries,
  deliveryAccessorials,
  deliveryStops,
  driverRequests,
  stopProofFiles,
  stopVisits,
  users,
} from "@/core/database/schemas";
import type {
  DeliveryAccessorial,
  DeliveryAccessorialInsert,
} from "@/core/database/schemas";
import { arrivalAreaShape } from "@/geofences/arrival-area.sql";

import { AccessorialWriteReturnedNoRowError } from "./accessorials.exceptions";

/** Delivery accessorial rows and the delivery facts their rules depend on. */
@Injectable()
export class AccessorialsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * Lock the organization's delivery for an accessorial write. Every write
   * path takes this lock first, as milestone writes do, so a recalculation
   * and a broker decision on the same row serialize.
   */
  async lockDelivery(organizationId: string, deliveryId: string) {
    const [delivery] = await this.txHost.tx
      .select({
        id: deliveries.id,
        organizationId: deliveries.organizationId,
        customerId: deliveries.customerId,
        carrierId: deliveries.carrierId,
        status: deliveries.status,
      })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, deliveryId)
        )
      )
      .for("update")
      .limit(1);

    return delivery ?? null;
  }

  async findDelivery(organizationId: string, deliveryId: string) {
    const [delivery] = await this.txHost.tx
      .select({
        id: deliveries.id,
        customerId: deliveries.customerId,
        carrierId: deliveries.carrierId,
        carrierDetentionFreeMinutes: deliveries.carrierDetentionFreeMinutes,
        carrierDetentionRateCents: deliveries.carrierDetentionRateCents,
        status: deliveries.status,
      })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, deliveryId)
        )
      )
      .limit(1);

    return delivery ?? null;
  }

  async findCustomerOverride(organizationId: string, customerId: string) {
    const [customer] = await this.txHost.tx
      .select({
        detentionFreeMinutes: customers.detentionFreeMinutes,
        detentionRateCents: customers.detentionRateCents,
      })
      .from(customers)
      .where(
        and(
          eq(customers.organizationId, organizationId),
          eq(customers.id, customerId)
        )
      )
      .limit(1);

    return customer ?? { detentionFreeMinutes: null, detentionRateCents: null };
  }

  /** The load's carrier and the detention terms it was booked with. */
  async findLoadCarrier(deliveryId: string) {
    const [delivery] = await this.txHost.tx
      .select({
        carrierId: deliveries.carrierId,
        detentionFreeMinutes: deliveries.carrierDetentionFreeMinutes,
        detentionRateCents: deliveries.carrierDetentionRateCents,
      })
      .from(deliveries)
      .where(eq(deliveries.id, deliveryId))
      .limit(1);

    return delivery ?? null;
  }

  /** Every accepted assignment of the delivery with whose driver it was. */
  async listAcceptedRequests(deliveryId: string) {
    const rows = await this.txHost.tx
      .select({
        carrierId: driverRequests.carrierId,
        detentionFreeMinutes: driverRequests.carrierDetentionFreeMinutes,
        detentionRateCents: driverRequests.carrierDetentionRateCents,
        acceptedAt: driverRequests.acceptedAt,
        cancelledAt: driverRequests.cancelledAt,
        revokedAt: driverRequests.revokedAt,
      })
      .from(driverRequests)
      .where(
        and(
          eq(driverRequests.deliveryId, deliveryId),
          isNotNull(driverRequests.acceptedAt)
        )
      );

    return rows.flatMap(({ acceptedAt, cancelledAt, revokedAt, ...row }) =>
      acceptedAt
        ? [
            {
              carrierId: row.carrierId,
              terms: {
                detentionFreeMinutes: row.detentionFreeMinutes,
                detentionRateCents: row.detentionRateCents,
              },
              acceptedAt,
              endedAt: cancelledAt ?? revokedAt,
            },
          ]
        : []
    );
  }

  /** The carrier's name, for the review card. */
  async findCarrierName(organizationId: string, carrierId: string) {
    const [carrier] = await this.txHost.tx
      .select({ name: carriers.name })
      .from(carriers)
      .where(
        and(
          eq(carriers.organizationId, organizationId),
          eq(carriers.id, carrierId)
        )
      )
      .limit(1);

    return carrier?.name ?? null;
  }

  async findCurrentStop(deliveryId: string, stopId: string) {
    const [stop] = await this.txHost.tx
      .select({
        id: deliveryStops.id,
        position: deliveryStops.position,
        locationName: deliveryStops.locationName,
        appointmentStart: deliveryStops.appointmentStart,
        arrivedAt: deliveryStops.arrivedAt,
        departedAt: deliveryStops.departedAt,
      })
      .from(deliveryStops)
      .where(
        and(
          eq(deliveryStops.deliveryId, deliveryId),
          eq(deliveryStops.id, stopId),
          isNull(deliveryStops.archivedAt)
        )
      )
      .limit(1);

    return stop ?? null;
  }

  /** The stop's label fields; archived stops keep their label for activity. */
  async findStopLabel(stopId: string) {
    const [stop] = await this.txHost.tx
      .select({
        locationName: deliveryStops.locationName,
        position: deliveryStops.position,
      })
      .from(deliveryStops)
      .where(eq(deliveryStops.id, stopId))
      .limit(1);

    return stop ?? { locationName: null, position: 0 };
  }

  /** Current stops in plan order, with what detention and evidence need. */
  listCurrentStops(deliveryId: string) {
    return this.txHost.tx
      .select({
        id: deliveryStops.id,
        position: deliveryStops.position,
        type: deliveryStops.type,
        locationName: deliveryStops.locationName,
        city: deliveryStops.city,
        timeZone: deliveryStops.timeZone,
        appointmentStart: deliveryStops.appointmentStart,
        appointmentEnd: deliveryStops.appointmentEnd,
        arrivedAt: deliveryStops.arrivedAt,
        departedAt: deliveryStops.departedAt,
        arrivalSource: deliveryStops.arrivalSource,
        departureSource: deliveryStops.departureSource,
        arrivalVisitId: deliveryStops.arrivalVisitId,
        departureVisitId: deliveryStops.departureVisitId,
        latitude: deliveryStops.latitude,
        longitude: deliveryStops.longitude,
        arrivalArea: arrivalAreaShape(deliveryStops),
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

  /** The delivery's confirmed stop visits, the evidence of presence at stops. */
  listConfirmedVisits(deliveryId: string) {
    return this.txHost.tx
      .select({
        id: stopVisits.id,
        stopId: stopVisits.stopId,
        enteredAt: stopVisits.enteredAt,
        exitedAt: stopVisits.exitedAt,
        lastInsideAt: stopVisits.lastInsideAt,
      })
      .from(stopVisits)
      .where(
        and(
          eq(stopVisits.deliveryId, deliveryId),
          isNotNull(stopVisits.confirmedAt)
        )
      )
      .orderBy(asc(stopVisits.enteredAt));
  }

  /** The customer's detention at a stop, the row automatic sync maintains. */
  async findReceivableDetentionForStop(stopId: string) {
    const [row] = await this.txHost.tx
      .select()
      .from(deliveryAccessorials)
      .where(
        and(
          eq(deliveryAccessorials.stopId, stopId),
          eq(deliveryAccessorials.kind, "detention"),
          eq(deliveryAccessorials.party, "receivable")
        )
      )
      .limit(1);

    return row ?? null;
  }

  /** The detention owed to a carrier at a stop, if any. */
  async findPayableDetentionForStop(stopId: string) {
    const [row] = await this.txHost.tx
      .select()
      .from(deliveryAccessorials)
      .where(
        and(
          eq(deliveryAccessorials.stopId, stopId),
          eq(deliveryAccessorials.kind, "detention"),
          eq(deliveryAccessorials.party, "payable")
        )
      )
      .limit(1);

    return row ?? null;
  }

  /** The payable derived from a receivable, if one was created. */
  async findBySource(sourceAccessorialId: string) {
    const [row] = await this.txHost.tx
      .select()
      .from(deliveryAccessorials)
      .where(eq(deliveryAccessorials.sourceAccessorialId, sourceAccessorialId))
      .limit(1);

    return row ?? null;
  }

  async findForUpdate(deliveryId: string, accessorialId: string) {
    const [row] = await this.txHost.tx
      .select()
      .from(deliveryAccessorials)
      .where(
        and(
          eq(deliveryAccessorials.deliveryId, deliveryId),
          eq(deliveryAccessorials.id, accessorialId)
        )
      )
      .for("update")
      .limit(1);

    return row ?? null;
  }

  async findByReceiptFile(receiptFileId: string) {
    const [row] = await this.txHost.tx
      .select()
      .from(deliveryAccessorials)
      .where(eq(deliveryAccessorials.receiptFileId, receiptFileId))
      .limit(1);

    return row ?? null;
  }

  /** Accessorials of a delivery with the decider's and payee carrier's names and the receipt's object, oldest first. */
  listForDelivery(deliveryId: string) {
    return this.txHost.tx
      .select({
        accessorial: deliveryAccessorials,
        decidedByName: users.name,
        carrierName: carriers.name,
        receiptObjectKey: stopProofFiles.objectKey,
      })
      .from(deliveryAccessorials)
      .leftJoin(users, eq(users.id, deliveryAccessorials.decidedBy))
      .leftJoin(
        carriers,
        and(
          eq(carriers.organizationId, deliveryAccessorials.organizationId),
          eq(carriers.id, deliveryAccessorials.carrierId)
        )
      )
      .leftJoin(
        stopProofFiles,
        and(
          eq(stopProofFiles.id, deliveryAccessorials.receiptFileId),
          eq(stopProofFiles.status, "uploaded")
        )
      )
      .where(eq(deliveryAccessorials.deliveryId, deliveryId))
      .orderBy(
        asc(deliveryAccessorials.createdAt),
        asc(deliveryAccessorials.id)
      );
  }

  async insert(values: DeliveryAccessorialInsert) {
    const [row] = await this.txHost.tx
      .insert(deliveryAccessorials)
      .values(values)
      .returning();

    if (!row) {
      throw new AccessorialWriteReturnedNoRowError();
    }

    return row;
  }

  async update(
    id: string,
    values: Partial<DeliveryAccessorialInsert>
  ): Promise<DeliveryAccessorial> {
    const [row] = await this.txHost.tx
      .update(deliveryAccessorials)
      .set(values)
      .where(eq(deliveryAccessorials.id, id))
      .returning();

    if (!row) {
      throw new AccessorialWriteReturnedNoRowError();
    }

    return row;
  }

  async remove(id: string) {
    await this.txHost.tx
      .delete(deliveryAccessorials)
      .where(eq(deliveryAccessorials.id, id));
  }
}
