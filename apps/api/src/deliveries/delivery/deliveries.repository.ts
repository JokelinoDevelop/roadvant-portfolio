import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { deliveryStops, deliveries } from "@/core/database/schemas";
import type {
  CustomerLocation,
  DeliveryInsert,
  DeliveryStopInsert,
} from "@/core/database/schemas";

import { DeliveryStatus } from "../delivery.enums";
import { geocodeStateForStop } from "../stops/stop-geocode-state";
import { normalizeStopPlanItem } from "../stops/stop-plan-normalizer";
import { DeliveryInsertReturnedNoRowError } from "./delivery.exceptions";
import type {
  CreateDeliveryInput,
  UpdateDeliveryInput,
} from "./dto/delivery-write.dto";

type CarrierTerms = Pick<
  DeliveryInsert,
  "carrierDetentionFreeMinutes" | "carrierDetentionRateCents"
>;

@Injectable()
export class DeliveriesRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async create(
    organizationId: string,
    userId: string,
    input: CreateDeliveryInput,
    carrierTerms: CarrierTerms = {},
    locations: ReadonlyMap<string, CustomerLocation> = new Map()
  ) {
    const [delivery] = await this.txHost.tx
      .insert(deliveries)
      .values({
        organizationId,
        createdBy: userId,
        loadNumber: input.loadNumber,
        customerId: input.customerId,
        customerReference: input.customerReference ?? null,
        carrierReference: input.carrierReference ?? null,
        notes: input.notes ?? null,
        rateCents: input.rateCents ?? null,
        carrierId: input.carrierId ?? null,
        rosterDriverId: input.rosterDriverId ?? null,
        carrierRateCents: input.carrierRateCents ?? null,
        driverPayCents: input.driverPayCents ?? null,
        ...carrierTerms,
        truckNumber: input.truckNumber ?? null,
        trailerNumber: input.trailerNumber ?? null,
        equipmentType: input.equipmentType ?? null,
        trailerLengthFt: input.trailerLengthFt ?? null,
        weightLb: input.weightLb ?? null,
        palletCount: input.palletCount ?? null,
      })
      .returning();

    if (!delivery) {
      throw new DeliveryInsertReturnedNoRowError();
    }

    if (input.stops?.length) {
      await this.txHost.tx.insert(deliveryStops).values(
        input.stops.map((stop, position) => {
          const fields = normalizeStopPlanItem(stop);

          return {
            deliveryId: delivery.id,
            position,
            ...fields,
            ...geocodeStateForStop(
              undefined,
              fields,
              fields.customerLocationId
                ? locations.get(fields.customerLocationId)
                : undefined
            ),
          };
        })
      );
    }

    return delivery;
  }

  /** Detaches every stop of the delivery, archived ones too, from customer locations. */
  async clearStopCustomerLocations(deliveryId: string): Promise<void> {
    await this.txHost.tx
      .update(deliveryStops)
      .set({ customerLocationId: null })
      .where(eq(deliveryStops.deliveryId, deliveryId));
  }

  /** Inserts a fully built delivery and its stops, e.g. a duplicate. */
  async insertWithStops(
    delivery: DeliveryInsert,
    buildStops: (deliveryId: string) => DeliveryStopInsert[]
  ) {
    const [inserted] = await this.txHost.tx
      .insert(deliveries)
      .values(delivery)
      .returning();

    if (!inserted) {
      throw new DeliveryInsertReturnedNoRowError();
    }

    const stops = buildStops(inserted.id);

    if (stops.length > 0) {
      await this.txHost.tx.insert(deliveryStops).values(stops);
    }

    return inserted;
  }

  async findByIdForUpdate(organizationId: string, id: string) {
    const [delivery] = await this.txHost.tx
      .select()
      .from(deliveries)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, id)
        )
      )
      .for("update")
      .limit(1);

    return delivery ?? null;
  }

  /** `carrierTerms` is the new carrier's snapshot when the carrier changes. */
  async update(
    organizationId: string,
    id: string,
    input: UpdateDeliveryInput,
    carrierTerms?: CarrierTerms
  ) {
    const [delivery] = await this.txHost.tx
      .update(deliveries)
      .set({
        loadNumber: input.loadNumber,
        customerId: input.customerId,
        customerReference: input.customerReference,
        carrierReference: input.carrierReference,
        notes: input.notes,
        rateCents: input.rateCents,
        carrierId: input.carrierId,
        rosterDriverId: input.rosterDriverId,
        carrierRateCents: input.carrierRateCents,
        driverPayCents: input.driverPayCents,
        ...carrierTerms,
        truckNumber: input.truckNumber,
        trailerNumber: input.trailerNumber,
        equipmentType: input.equipmentType,
        trailerLengthFt: input.trailerLengthFt,
        weightLb: input.weightLb,
        palletCount: input.palletCount,
      })
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, id)
        )
      )
      .returning();

    return delivery ?? null;
  }

  /**
   * Sets or clears the Needs attention snooze. Setting a load aside is not a
   * change to the load, so `updatedAt` keeps its value.
   */
  async setAttentionSnooze(
    organizationId: string,
    id: string,
    until: Date | null
  ) {
    const [delivery] = await this.txHost.tx
      .update(deliveries)
      .set({
        attentionSnoozedUntil: until,
        updatedAt: sql`${deliveries.updatedAt}`,
      })
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, id)
        )
      )
      .returning({
        attentionSnoozedUntil: deliveries.attentionSnoozedUntil,
        status: deliveries.status,
      });

    return delivery ?? null;
  }

  /** The assigned driver's truck/trailer write; the caller holds the delivery lock. */
  async updateEquipmentNumbers(
    deliveryId: string,
    numbers: Pick<DeliveryInsert, "truckNumber" | "trailerNumber">
  ) {
    const [delivery] = await this.txHost.tx
      .update(deliveries)
      .set(numbers)
      .where(eq(deliveries.id, deliveryId))
      .returning();

    return delivery ?? null;
  }

  findCurrentStops(deliveryId: string) {
    return this.txHost.tx
      .select()
      .from(deliveryStops)
      .where(
        and(
          eq(deliveryStops.deliveryId, deliveryId),
          isNull(deliveryStops.archivedAt)
        )
      )
      .orderBy(asc(deliveryStops.position));
  }

  async updateLifecycle(
    organizationId: string,
    id: string,
    status: typeof DeliveryStatus.Completed | typeof DeliveryStatus.Cancelled,
    actorId: string
  ) {
    const now = new Date();

    const [delivery] = await this.txHost.tx
      .update(deliveries)
      .set(
        status === DeliveryStatus.Completed
          ? {
              status,
              completedAt: now,
              completedBy: actorId,
            }
          : {
              status,
              cancelledAt: now,
              cancelledBy: actorId,
            }
      )
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, id)
        )
      )
      .returning();

    return delivery ?? null;
  }

  /** Records which accepted assignment a cancellation revoked. */
  async recordCancelledAssignment(
    organizationId: string,
    id: string,
    requestId: string
  ) {
    await this.txHost.tx
      .update(deliveries)
      .set({ cancelledAssignmentId: requestId })
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, id)
        )
      );
  }
}
