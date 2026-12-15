import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import type { CustomerLocation } from "@/core/database/schemas";
import {
  deliveryAccessorials,
  deliveryStops,
  deliveries,
  driverRequests,
  stopMilestoneHistory,
} from "@/core/database/schemas";
import { arrivalAreaValues } from "@/geofences/arrival-area.sql";

import { DriverRequestState } from "../delivery.enums";
import type { StopPlanItem } from "./dto/stop-plan.dto";
import { geocodeStateForStop } from "./stop-geocode-state";
import { normalizeStopPlanItem } from "./stop-plan-normalizer";

@Injectable()
export class StopPlansRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findCurrent(deliveryId: string) {
    const stops = await this.txHost.tx
      .select()
      .from(deliveryStops)
      .where(
        and(
          eq(deliveryStops.deliveryId, deliveryId),
          isNull(deliveryStops.archivedAt)
        )
      )
      .orderBy(deliveryStops.position);

    return stops;
  }

  async hasActiveRequest(deliveryId: string) {
    const [request] = await this.txHost.tx
      .select({ id: driverRequests.id })
      .from(driverRequests)
      .where(
        and(
          eq(driverRequests.deliveryId, deliveryId),
          inArray(driverRequests.state, [
            DriverRequestState.Pending,
            DriverRequestState.Accepted,
          ])
        )
      )
      .limit(1);

    return Boolean(request);
  }

  async replace(
    deliveryId: string,
    oldStops: Awaited<ReturnType<StopPlansRepository["findCurrent"]>>,
    stops: StopPlanItem[],
    locations: ReadonlyMap<string, CustomerLocation> = new Map()
  ) {
    const retainedIds = new Set(
      stops.flatMap((stop) => (stop.id ? [stop.id] : []))
    );

    const removed = oldStops.filter((stop) => !retainedIds.has(stop.id));

    const removedIds = removed.map((stop) => stop.id);

    if (removedIds.length) {
      const history = await this.txHost.tx
        .select({ stopId: stopMilestoneHistory.stopId })
        .from(stopMilestoneHistory)
        .where(inArray(stopMilestoneHistory.stopId, removedIds));

      // A charge (and a lumper receipt behind it) must outlive its stop
      // leaving the plan, like milestone history does.
      const charges = await this.txHost.tx
        .select({ stopId: deliveryAccessorials.stopId })
        .from(deliveryAccessorials)
        .where(inArray(deliveryAccessorials.stopId, removedIds));

      const mustArchive = new Set([
        ...history.map((entry) => entry.stopId),
        ...charges.map((charge) => charge.stopId),
      ]);

      const currentMilestones = removed.find(
        (stop) => stop.arrivedAt || stop.departedAt
      );

      if (currentMilestones) {
        return { conflictStopId: currentMilestones.id };
      }

      const archiveIds = removedIds.filter((id) => mustArchive.has(id));

      const deleteIds = removedIds.filter((id) => !mustArchive.has(id));

      if (archiveIds.length) {
        await this.txHost.tx
          .update(deliveryStops)
          .set({ archivedAt: new Date() })
          .where(inArray(deliveryStops.id, archiveIds));
      }

      if (deleteIds.length) {
        await this.txHost.tx
          .delete(deliveryStops)
          .where(inArray(deliveryStops.id, deleteIds));
      }
    }

    const retained = oldStops.filter((stop) => retainedIds.has(stop.id));

    if (retained.length) {
      await this.txHost.tx
        .update(deliveryStops)
        .set({ position: sql`${deliveryStops.position} + 100000000` })
        .where(
          inArray(
            deliveryStops.id,
            retained.map((stop) => stop.id)
          )
        );
    }

    const retainedById = new Map(retained.map((stop) => [stop.id, stop]));

    await Promise.all(
      stops.map((stop, position) => {
        const fields = normalizeStopPlanItem(stop);
        const previous = stop.id ? retainedById.get(stop.id) : undefined;

        const location = fields.customerLocationId
          ? locations.get(fields.customerLocationId)
          : undefined;

        const value = {
          deliveryId,
          position,
          ...fields,
          ...geocodeStateForStop(previous, fields, location),
          ...arrivalAreaForStop(stop, previous, location),
        };

        return stop.id
          ? this.txHost.tx
              .update(deliveryStops)
              .set(value)
              .where(
                and(
                  eq(deliveryStops.id, stop.id),
                  eq(deliveryStops.deliveryId, deliveryId)
                )
              )
          : this.txHost.tx.insert(deliveryStops).values(value);
      })
    );

    return { conflictStopId: null };
  }

  async touchDelivery(deliveryId: string): Promise<void> {
    await this.txHost.tx
      .update(deliveries)
      .set({ updatedAt: new Date() })
      .where(eq(deliveries.id, deliveryId));
  }
}

/**
 * Arrival area columns for a written stop: the one sent with the plan, else
 * a copy of a newly picked location's (the stop keeps its own copy, like the
 * address), else nothing, so a retained stop keeps its own.
 */
function arrivalAreaForStop(
  stop: StopPlanItem,
  previous: { customerLocationId: string | null } | undefined,
  location: CustomerLocation | undefined
) {
  if (stop.arrivalArea !== undefined) {
    return arrivalAreaValues(stop.arrivalArea);
  }

  const newlyPicked =
    location !== undefined && previous?.customerLocationId !== location.id;

  return newlyPicked
    ? {
        arrivalRadiusMeters: location.arrivalRadiusMeters,
        arrivalOutline: location.arrivalOutline,
      }
    : {};
}
