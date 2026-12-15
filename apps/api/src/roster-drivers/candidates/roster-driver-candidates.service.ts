import { Injectable } from "@nestjs/common";

import { estimatedDriveSeconds } from "@/deliveries/routing/estimated-drive";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import { toAvailability } from "../roster-driver-availability.sql";
import { CandidatePickupDeliveryNotFoundException } from "../roster-driver.exceptions";
import { feasibilityFor, rankCandidates } from "./candidate-ranking";
import type { PickupWindow } from "./candidate-ranking";
import {
  CandidateRoutingService,
  ROUTED_CANDIDATES,
} from "./candidate-routing.service";
import type {
  RosterDriverCandidate,
  RosterDriverCandidatesQuery,
  RosterDriverCandidatesResponseInput,
} from "./dto/roster-driver-candidates.dto";
import type {
  RosterDriverPosition,
  RosterDriverPositionsResponseInput,
} from "./dto/roster-driver-positions.dto";
import { RosterDriverCandidatesRepository } from "./roster-driver-candidates.repository";

type Pickup = {
  latitude: number;
  longitude: number;
  window: PickupWindow;
};

type CandidateRow = Awaited<
  ReturnType<RosterDriverCandidatesRepository["findCandidates"]>
>[number];

/**
 * Ranks the organization's roster drivers for a pickup: who can best take
 * the load given where they will be free, when, and the pickup window. It
 * informs and never decides: every current driver is returned. Drive times
 * are estimated for everyone and routed for the best few; routing failures
 * keep the estimates.
 */
@Injectable()
export class RosterDriverCandidatesService {
  constructor(
    private readonly repository: RosterDriverCandidatesRepository,
    private readonly routing: CandidateRoutingService
  ) {}

  /**
   * Ranks the roster for a pickup. A `deliveryId` outside the viewer's
   * customer scope is a 404, like another organization's delivery.
   */
  async rank(
    organizationId: string,
    scope: CustomerScope,
    query: RosterDriverCandidatesQuery
  ): Promise<RosterDriverCandidatesResponseInput> {
    const pickup = await this.resolvePickup(organizationId, scope, query);

    const rows = await this.repository.findCandidates(
      organizationId,
      scope,
      pickup
    );

    const estimated = rankCandidates(
      rows.map((row) => toCandidate(row, pickup))
    );

    const ranked = pickup
      ? await this.withRoutedDriveTimes(estimated, pickup)
      : estimated;

    return {
      pickup: pickup && {
        latitude: pickup.latitude,
        longitude: pickup.longitude,
        windowStart: pickup.window.start,
        windowEnd: pickup.window.end,
      },
      data: ranked,
    };
  }

  /**
   * Where every current driver is, for the roster's map: the truck's live
   * position while on a load, otherwise the last drop or the home base the
   * ranking would measure from, and where a load they run ends. Nothing is
   * ranked or routed.
   */
  async locate(
    organizationId: string,
    scope: CustomerScope
  ): Promise<RosterDriverPositionsResponseInput> {
    const rows = await this.repository.findCandidates(
      organizationId,
      scope,
      null
    );

    return {
      data: rows.map((row) => {
        const availability = toAvailability(row);

        return {
          id: row.id,
          name: row.name,
          truckNumber: row.truckNumber,
          availability,
          position: toPosition(row),
          // The end of a load outside the viewer's scope stays unsaid.
          headingTo:
            row.originKind === "current_load_end" && availability.delivery
              ? { city: row.originCity, region: row.originRegion }
              : null,
        };
      }),
    };
  }

  private async resolvePickup(
    organizationId: string,
    scope: CustomerScope,
    query: RosterDriverCandidatesQuery
  ): Promise<Pickup | null> {
    if (query.deliveryId === undefined) {
      return {
        latitude: query.latitude ?? 0,
        longitude: query.longitude ?? 0,
        window: {
          start: query.windowStart ? new Date(query.windowStart) : null,
          end: query.windowEnd ? new Date(query.windowEnd) : null,
        },
      };
    }

    const delivery = await this.repository.findDeliveryPickup(
      organizationId,
      scope,
      query.deliveryId
    );

    if (!delivery) {
      throw new CandidatePickupDeliveryNotFoundException();
    }

    const { pickup } = delivery;

    if (!pickup || pickup.latitude === null || pickup.longitude === null) {
      return null;
    }

    return {
      latitude: pickup.latitude,
      longitude: pickup.longitude,
      window: { start: pickup.appointmentStart, end: pickup.appointmentEnd },
    };
  }

  /** Replaces the best few estimates with routed times, then ranks again. */
  private async withRoutedDriveTimes(
    candidates: RosterDriverCandidate[],
    pickup: Pickup
  ) {
    const routable = candidates
      .filter((candidate) => candidate.origin.coordinates !== null)
      .slice(0, ROUTED_CANDIDATES);

    const routed = await this.routing.driveSeconds(
      routable.map((candidate) => candidate.origin.coordinates ?? pickup),
      pickup
    );

    const routedById = new Map(
      routable.map((candidate, index) => [candidate.id, routed[index] ?? null])
    );

    return rankCandidates(
      candidates.map((candidate) => {
        const driveSeconds = routedById.get(candidate.id);

        if (driveSeconds === null || driveSeconds === undefined) {
          return candidate;
        }

        return {
          ...candidate,
          driveSeconds,
          driveSource: "routed" as const,
          feasibility: feasibilityFor(
            candidate.availableAt,
            driveSeconds,
            pickup.window
          ),
        };
      })
    );
  }
}

/**
 * A driver on a load is where their truck last reported, or nowhere: the
 * end of their load is where they will be, not where they are.
 */
function toPosition(row: CandidateRow): RosterDriverPosition | null {
  if (row.availabilityStatus === "on_load") {
    return row.liveLatitude === null || row.liveLongitude === null
      ? null
      : {
          kind: "live",
          latitude: row.liveLatitude,
          longitude: row.liveLongitude,
          city: null,
          region: null,
          at: row.livePositionAt,
        };
  }

  if (
    (row.originKind !== "last_drop" && row.originKind !== "home_base") ||
    row.originLatitude === null ||
    row.originLongitude === null
  ) {
    return null;
  }

  return {
    kind: row.originKind,
    latitude: row.originLatitude,
    longitude: row.originLongitude,
    city: row.originCity,
    region: row.originRegion,
    at: row.originAt,
  };
}

function toCandidate(
  row: CandidateRow,
  pickup: Pickup | null
): RosterDriverCandidate {
  const driveSeconds =
    row.distanceMeters === null
      ? null
      : estimatedDriveSeconds(row.distanceMeters);

  const originCoordinates =
    row.originLatitude === null || row.originLongitude === null
      ? null
      : { latitude: row.originLatitude, longitude: row.originLongitude };

  const livePosition =
    row.livePositionAt === null ||
    row.liveLatitude === null ||
    row.liveLongitude === null
      ? null
      : {
          latitude: row.liveLatitude,
          longitude: row.liveLongitude,
          at: row.livePositionAt,
        };

  return {
    id: row.id,
    name: row.name,
    truckNumber: row.truckNumber,
    trailerNumber: row.trailerNumber,
    offDutyUntil: row.offDutyUntil,
    hasJoined: row.hasJoined,
    availability: toAvailability(row),
    origin: {
      kind: row.originKind,
      city: row.originCity,
      region: row.originRegion,
      at: row.originAt,
      coordinates: originCoordinates,
    },
    livePosition,
    distanceMeters: row.distanceMeters,
    driveSeconds,
    driveSource: driveSeconds === null ? null : "estimated",
    availableAt: row.availableAt,
    feasibility: pickup
      ? feasibilityFor(row.availableAt, driveSeconds, pickup.window)
      : "unknown",
  };
}
