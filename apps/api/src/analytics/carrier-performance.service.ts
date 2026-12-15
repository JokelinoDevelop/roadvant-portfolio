import { Injectable } from "@nestjs/common";

import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import {
  averageDwellMinutes,
  onTimePercent,
  totalsByStopType,
} from "./analytics.helpers";
import type { StopTotals } from "./analytics.helpers";
import { CarrierPerformanceRepository } from "./carrier-performance.repository";
import type { CarrierPerformanceResponseInput } from "./dto/carrier-performance.dto";

function stopTypePerformance(totals: StopTotals) {
  return {
    onTimePercent: onTimePercent(totals),
    averageDwellMinutes: averageDwellMinutes(totals),
  };
}

/**
 * A carrier's performance computed live: loads, on-time and dwell at pickups
 * and drop-offs of its completed loads, and detention owed to it (empty for
 * actors who cannot see carrier pay). The caller has already resolved the
 * carrier within the organization.
 */
@Injectable()
export class CarrierPerformanceService {
  constructor(private readonly repository: CarrierPerformanceRepository) {}

  async getPerformance(
    organizationId: string,
    carrierId: string,
    customerScope: CustomerScope,
    canViewCarrierPay: boolean
  ): Promise<CarrierPerformanceResponseInput> {
    const scope = { organizationId, carrierId, customerScope };

    const [loads, stops, detention] = await Promise.all([
      this.repository.loadCounts(scope),
      this.repository.stopStats(scope),
      canViewCarrierPay ? this.repository.detentionTotals(scope) : [],
    ]);

    const totals = totalsByStopType(
      stops.map((row) => ({ ...row, group: carrierId }))
    );

    return {
      loads,
      pickup: stopTypePerformance(totals.pickup),
      dropoff: stopTypePerformance(totals.dropoff),
      detention,
    };
  }
}
