import { Injectable } from "@nestjs/common";

import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import { DeliveryPlanningRepository } from "./delivery-planning.repository";
import type {
  LaneHistoryQuery,
  LaneHistoryResponseInput,
} from "./dto/lane-history.dto";
import type { NextLoadNumberResponseInput } from "./dto/next-load-number.dto";
import type { RecentCustomersResponseInput } from "./dto/recent-customers.dto";
import type { RecentLanesResponseInput } from "./dto/recent-lanes.dto";
import {
  countDriverRuns,
  LANE_RATE_SAMPLE,
  summarizeLaneRates,
} from "./lane-rates";
import { nextLoadNumber, splitLoadNumber } from "./load-number-sequence";
import { groupRecentLanes } from "./recent-lanes";

/** What the composer suggests from the organization's own loads. */
@Injectable()
export class DeliveryPlanningService {
  constructor(private readonly repository: DeliveryPlanningRepository) {}

  /**
   * The next free number in the sequence the organization's latest load
   * uses (its prefix, the highest number after it, plus one). Null when the
   * organization has no load yet, or its latest number does not end in digits.
   */
  async suggestLoadNumber(
    organizationId: string
  ): Promise<NextLoadNumberResponseInput> {
    const latest = await this.repository.findLatestLoadNumber(organizationId);
    const parts = latest === undefined ? null : splitLoadNumber(latest);

    if (!parts) {
      return { loadNumber: null };
    }

    const highest = await this.repository.findHighestInSequence(
      organizationId,
      parts.prefix
    );

    return {
      loadNumber: nextLoadNumber(
        parts.prefix,
        BigInt(highest ?? parts.digits),
        parts.digits.length
      ),
    };
  }

  /**
   * What the customer paid on the lane lately, and which roster drivers ran
   * it: the newest booked loads with a rate, their range and median, and run
   * counts per driver over the last year.
   */
  async laneHistory(
    organizationId: string,
    scope: CustomerScope,
    query: LaneHistoryQuery
  ): Promise<LaneHistoryResponseInput> {
    // A customer outside the viewer's teams reads as one with no history.
    const loads = await this.repository.findLaneLoads(
      organizationId,
      scope,
      query.customerId,
      {
        customerLocationId: query.pickupLocationId,
        city: query.pickupCity,
        region: query.pickupRegion,
      },
      {
        customerLocationId: query.dropoffLocationId,
        city: query.dropoffCity,
        region: query.dropoffRegion,
      }
    );

    const recentLoads = loads
      .flatMap(({ rateCents, ...load }) =>
        rateCents === null ? [] : [{ ...load, rateCents }]
      )
      .slice(0, LANE_RATE_SAMPLE)
      .map(({ deliveryId, loadNumber, rateCents, createdAt }) => ({
        deliveryId,
        loadNumber,
        rateCents,
        createdAt,
      }));

    return {
      recentLoads,
      rates: summarizeLaneRates(recentLoads.map((load) => load.rateCents)),
      driverRuns: countDriverRuns(loads.map((load) => load.rosterDriverId)),
    };
  }

  /**
   * The customer's most used lanes over the last year, to start a load from:
   * each with its newest load, usual roster driver and, for members who may
   * read rates, its usual rate and driver pay.
   */
  async recentLanes(
    organizationId: string,
    scope: CustomerScope,
    customerId: string,
    canReadRates: boolean
  ): Promise<RecentLanesResponseInput> {
    const loads = await this.repository.findRecentLaneLoads(
      organizationId,
      scope,
      customerId
    );

    return { data: groupRecentLanes(loads, canReadRates) };
  }

  /** The customers the organization booked for most recently. */
  async recentCustomers(
    organizationId: string,
    scope: CustomerScope
  ): Promise<RecentCustomersResponseInput> {
    return {
      data: await this.repository.findRecentCustomers(organizationId, scope),
    };
  }
}
