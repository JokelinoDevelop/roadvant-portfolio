import { Injectable } from "@nestjs/common";

import type { CustomerLocation } from "@/core/database/schemas";
import { CustomerLocationsService } from "@/customers/locations/customer-locations.service";

type PlannedStopReference = {
  id?: string;
  customerLocationId?: string | null;
};

type SavedStopReference = { id: string; customerLocationId: string | null };

/**
 * The customer locations a stop plan was picked from. Call inside the stop
 * write transaction, after locking the delivery.
 */
@Injectable()
export class StopLocationsService {
  constructor(private readonly customerLocations: CustomerLocationsService) {}

  /**
   * Locks the referenced locations of the delivery's customer and checks the
   * newly picked ones: a new stop's reference, or a retained stop whose
   * reference changed. A retained stop keeps its existing reference even
   * after that location is archived.
   * @returns the referenced locations by id, to seed the stops' coordinates.
   */
  lockForPlan(
    scope: { organizationId: string; customerId: string },
    plan: readonly PlannedStopReference[],
    savedStops: readonly SavedStopReference[] = []
  ): Promise<Map<string, CustomerLocation>> {
    const savedReferences = new Map(
      savedStops.map((stop) => [stop.id, stop.customerLocationId])
    );

    const referencedIds = plan.flatMap((stop) =>
      stop.customerLocationId ? [stop.customerLocationId] : []
    );

    const newlyPickedIds = new Set(
      plan.flatMap((stop) =>
        stop.customerLocationId &&
        (!stop.id || savedReferences.get(stop.id) !== stop.customerLocationId)
          ? [stop.customerLocationId]
          : []
      )
    );

    return this.customerLocations.lockForStops(
      scope,
      referencedIds,
      newlyPickedIds
    );
  }
}
