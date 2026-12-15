import { Injectable } from "@nestjs/common";

import { ActivityWriterRepository } from "../../activity/activity-writer.repository";
import { accessorialActivity } from "../accessorial-activity";
import { AccessorialsRepository } from "../accessorials.repository";
import { AccessorialSettingsRepository } from "../settings/accessorial-settings.repository";
import { CarrierDetentionService } from "./carrier-detention.service";
import { resolveDetentionRules } from "./detention-calculation";
import { planDetentionSync } from "./detention-sync-plan";

type DeliveryRef = {
  id: string;
  organizationId: string;
  customerId: string;
};

/**
 * Keeps a stop's automatic (receivable) detention row in step with its
 * arrival and departure taps (rules in `detention-sync-plan.ts`). Payable
 * detention owed to the carrier follows the same taps (`CarrierDetentionService`).
 */
@Injectable()
export class DetentionService {
  constructor(
    private readonly accessorials: AccessorialsRepository,
    private readonly settings: AccessorialSettingsRepository,
    private readonly activity: ActivityWriterRepository,
    private readonly carrierDetention: CarrierDetentionService
  ) {}

  /**
   * Create, recalculate or remove the stop's detention after its taps or
   * appointment change, with an activity event for each change. Must run
   * inside that write's transaction while it holds the delivery lock, so the
   * charge commits or rolls back with the times it was derived from.
   */
  async syncStop(
    delivery: DeliveryRef,
    stopId: string,
    actorId: string | null
  ) {
    const stop = await this.accessorials.findCurrentStop(delivery.id, stopId);

    if (!stop) {
      return;
    }

    const [existing, defaults, customerOverride] = await Promise.all([
      this.accessorials.findReceivableDetentionForStop(stopId),
      this.settings.find(delivery.organizationId),
      this.accessorials.findCustomerOverride(
        delivery.organizationId,
        delivery.customerId
      ),
    ]);

    const customerRules = resolveDetentionRules(defaults, customerOverride);
    const plan = planDetentionSync(existing, stop, customerRules);

    await this.applyReceivablePlan(delivery, stop, existing, plan, actorId);

    // Detention owed to the carrier follows the same taps.
    await this.carrierDetention.syncStop(
      delivery,
      stop,
      customerRules,
      actorId
    );
  }

  private async applyReceivablePlan(
    delivery: DeliveryRef,
    stop: NonNullable<
      Awaited<ReturnType<AccessorialsRepository["findCurrentStop"]>>
    >,
    existing: Awaited<
      ReturnType<AccessorialsRepository["findReceivableDetentionForStop"]>
    >,
    plan: ReturnType<typeof planDetentionSync>,
    actorId: string | null
  ) {
    const now = new Date();

    switch (plan.action) {
      case "none": {
        return;
      }

      case "create": {
        const created = await this.accessorials.insert({
          organizationId: delivery.organizationId,
          deliveryId: delivery.id,
          stopId: stop.id,
          kind: "detention",
          ...plan.values,
        });

        await this.activity.append(
          accessorialActivity(created, stop, {
            action: "calculated",
            actorId,
            note: null,
            occurredAt: now,
          })
        );

        return;
      }

      case "update": {
        const updated = await this.accessorials.update(plan.id, plan.values);

        await this.activity.append(
          accessorialActivity(updated, stop, {
            action: "recalculated",
            actorId,
            note: null,
            occurredAt: now,
          })
        );

        return;
      }

      default: {
        if (!existing) {
          return;
        }

        await this.accessorials.remove(plan.id);

        await this.activity.append(
          accessorialActivity(existing, stop, {
            action: "removed",
            actorId,
            note: null,
            occurredAt: now,
          })
        );
      }
    }
  }
}
