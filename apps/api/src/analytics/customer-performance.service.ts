import { Injectable } from "@nestjs/common";

import {
  averageDwellMinutes,
  onTimePercent,
  totalsByStopType,
} from "./analytics.helpers";
import type { StopTotals } from "./analytics.helpers";
import { AnalyticsRepository } from "./analytics.repository";
import type { AnalyticsRange } from "./analytics.types";
import { CustomerPerformanceRepository } from "./customer-performance.repository";
import type { CustomerPerformancePeriod } from "./customer-performance.repository";
import type { CustomerPerformanceResponseInput } from "./dto/customer-performance.dto";

function stopTypePerformance(totals: StopTotals) {
  return {
    onTimePercent: onTimePercent(totals),
    averageDwellMinutes: averageDwellMinutes(totals),
  };
}

/**
 * A customer's performance computed live: loads, revenue, on-time and dwell
 * at pickups and drop-offs of its completed loads, and the detention charged
 * to it — all-time, or for the loads created in `range` on the organization's
 * calendar. Revenue is empty for actors who cannot read rates. The caller has
 * already resolved the customer within the organization.
 */
@Injectable()
export class CustomerPerformanceService {
  constructor(
    private readonly repository: CustomerPerformanceRepository,
    private readonly analyticsRepository: AnalyticsRepository
  ) {}

  async getPerformance(
    organizationId: string,
    customerId: string,
    range: AnalyticsRange | null,
    canReadRates: boolean
  ): Promise<CustomerPerformanceResponseInput> {
    const period = range
      ? { range, timeZone: await this.findTimeZone(organizationId) }
      : null;

    const scope = { organizationId, customerId, period };

    const [loads, revenue, stops, detention] = await Promise.all([
      this.repository.loadCounts(scope),
      canReadRates ? this.repository.revenueTotals(scope) : [],
      this.repository.stopStats(scope),
      this.repository.detentionTotals(scope),
    ]);

    const totals = totalsByStopType(
      stops.map((row) => ({ ...row, group: customerId }))
    );

    return {
      range: rangeOf(period),
      loads,
      revenue,
      pickup: stopTypePerformance(totals.pickup),
      dropoff: stopTypePerformance(totals.dropoff),
      detention,
    };
  }

  private async findTimeZone(organizationId: string): Promise<string> {
    // The session's active organization was resolved by the auth layer, so a
    // missing row is an invariant violation.
    const timeZone =
      await this.analyticsRepository.findTimeZone(organizationId);

    if (!timeZone) {
      throw new Error(`Organization ${organizationId} has no time zone`);
    }

    return timeZone;
  }
}

function rangeOf(period: CustomerPerformancePeriod) {
  return period ? { ...period.range, timeZone: period.timeZone } : null;
}
