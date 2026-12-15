import { Injectable } from "@nestjs/common";
import { OutboxRelay } from "@nestjs/outbox";
import { HealthIndicatorService } from "@nestjs/terminus";

/**
 * Outbox lag, for monitoring only: always up. A backlog is shared by every
 * instance, so it is no reason to stop routing traffic to this one.
 */
@Injectable()
export class OutboxHealthIndicator {
  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    private readonly relay: OutboxRelay
  ) {}

  async isHealthy(key: string) {
    const indicator = this.healthIndicatorService.check(key);

    try {
      const { lagMs, pending, deadLetters } = await this.relay.stats();

      return indicator.up({ lagMs, pending, deadLetters });
    } catch {
      // Information only; the database check reports an unreachable store.
      return indicator.up({ stats: "unavailable" });
    }
  }
}
