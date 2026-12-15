import { Injectable } from "@nestjs/common";

import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import {
  averageDwellMinutes,
  onTimePercent,
  totalsByStopType,
} from "./analytics.helpers";
import type { StopTotals } from "./analytics.helpers";
import type { RosterDriverPerformanceResponseInput } from "./dto/roster-driver-performance.dto";
import { RosterDriverPerformanceRepository } from "./roster-driver-performance.repository";

function stopTypePerformance(totals: StopTotals) {
  return {
    onTimePercent: onTimePercent(totals),
    averageDwellMinutes: averageDwellMinutes(totals),
  };
}

/**
 * A roster driver's performance computed live: loads, and on-time and dwell
 * at pickups and drop-offs of their completed loads. The caller has already
 * resolved the driver within the organization.
 */
@Injectable()
export class RosterDriverPerformanceService {
  constructor(private readonly repository: RosterDriverPerformanceRepository) {}

  async getPerformance(
    organizationId: string,
    rosterDriverId: string,
    customerScope: CustomerScope
  ): Promise<RosterDriverPerformanceResponseInput> {
    const scope = { organizationId, rosterDriverId, customerScope };

    const [loads, stops] = await Promise.all([
      this.repository.loadCounts(scope),
      this.repository.stopStats(scope),
    ]);

    const totals = totalsByStopType(
      stops.map((row) => ({ ...row, group: rosterDriverId }))
    );

    return {
      loads,
      pickup: stopTypePerformance(totals.pickup),
      dropoff: stopTypePerformance(totals.dropoff),
    };
  }
}
