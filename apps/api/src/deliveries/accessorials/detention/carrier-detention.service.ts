import { Injectable } from "@nestjs/common";

import type { DeliveryAccessorial } from "@/core/database/schemas";

import { ActivityWriterRepository } from "../../activity/activity-writer.repository";
import { accessorialActivity } from "../accessorial-activity";
import type { AccessorialActivityAction } from "../accessorial-activity";
import { AccessorialsRepository } from "../accessorials.repository";
import { mirrorCustomerDetention } from "./carrier-detention-plan";
import {
  carrierDetentionRules,
  carrierPayeeFor,
  hasOwnTerms,
} from "./carrier-payee";
import type { CarrierPayee } from "./carrier-payee";
import type { DetentionRules, StopTimes } from "./detention-calculation";
import { planDetentionSync } from "./detention-sync-plan";
import type { DetentionSnapshot } from "./detention-sync-plan";

type DeliveryRef = { id: string; organizationId: string };

type ActivityStop = { locationName: string | null; position: number };

/**
 * Detention owed to the carrier (payable). It is owed to the carrier whose
 * driver held the accepted assignment when the wait started, so a later
 * carrier change never moves it.
 *
 * - A carrier booked with its own terms is owed from the stop's taps under
 *   those terms, whether or not the customer is charged (`syncStop`).
 * - A carrier without terms is owed what the customer was charged, once the
 *   broker approves that charge (`createPayableFor`).
 *
 * Every write runs in the caller's transaction while it holds the delivery lock.
 */
@Injectable()
export class CarrierDetentionService {
  constructor(
    private readonly accessorials: AccessorialsRepository,
    private readonly activity: ActivityWriterRepository
  ) {}

  /**
   * Create, recalculate or remove a stop's payable after its taps change,
   * for a payee with its own terms, with the receivable's rules as the
   * fallback for any term the carrier lacks. Approved, waived, paid and
   * adjusted payables are never touched.
   */
  async syncStop(
    delivery: DeliveryRef,
    stop: StopTimes & ActivityStop & { id: string },
    customerRules: DetentionRules,
    actorId: string | null
  ) {
    const existing = await this.accessorials.findPayableDetentionForStop(
      stop.id
    );

    const waitStartedAt = stop.arrivedAt ?? existing?.waitStartedAt ?? null;

    const payee = waitStartedAt
      ? await this.payeeFor(delivery.id, waitStartedAt)
      : null;

    if (!(payee && hasOwnTerms(payee.terms))) {
      return;
    }

    const plan = planDetentionSync(
      existing,
      stop,
      carrierDetentionRules(customerRules, payee.terms)
    );

    switch (plan.action) {
      case "none": {
        return;
      }

      case "create": {
        await this.insertPayable(delivery, stop, payee, plan.values, actorId);

        return;
      }

      case "update": {
        const updated = await this.accessorials.update(plan.id, {
          ...plan.values,
          carrierId: payee.carrierId,
        });

        await this.record(updated, stop, "recalculated", actorId);

        return;
      }

      default: {
        if (existing) {
          await this.accessorials.remove(plan.id);
          await this.record(existing, stop, "removed", actorId);
        }
      }
    }
  }

  /**
   * After the broker approves the customer's detention: owe the same to a
   * payee without its own terms (`carrier-detention-plan.ts`). Idempotent
   * per stop, so approving again after a waiver never owes twice; payees
   * with terms are already handled from the taps.
   */
  async createPayableFor(receivable: DeliveryAccessorial, actorId: string) {
    if (
      receivable.kind !== "detention" ||
      receivable.party !== "receivable" ||
      receivable.waitStartedAt === null
    ) {
      return;
    }

    const payee = await this.payeeFor(
      receivable.deliveryId,
      receivable.waitStartedAt
    );

    if (!payee || hasOwnTerms(payee.terms)) {
      return;
    }

    const existing = await this.accessorials.findPayableDetentionForStop(
      receivable.stopId
    );

    const values = mirrorCustomerDetention(receivable);

    if (existing || !values) {
      return;
    }

    const stop = await this.accessorials.findStopLabel(receivable.stopId);

    await this.insertPayable(
      {
        id: receivable.deliveryId,
        organizationId: receivable.organizationId,
      },
      { ...stop, id: receivable.stopId },
      payee,
      values,
      actorId,
      receivable.id
    );
  }

  private async payeeFor(deliveryId: string, waitStartedAt: Date) {
    const [loadCarrier, requests] = await Promise.all([
      this.accessorials.findLoadCarrier(deliveryId),
      this.accessorials.listAcceptedRequests(deliveryId),
    ]);

    const fallback: CarrierPayee | null = loadCarrier?.carrierId
      ? {
          carrierId: loadCarrier.carrierId,
          terms: {
            detentionFreeMinutes: loadCarrier.detentionFreeMinutes,
            detentionRateCents: loadCarrier.detentionRateCents,
          },
        }
      : null;

    return carrierPayeeFor(waitStartedAt, requests, fallback);
  }

  private async insertPayable(
    delivery: DeliveryRef,
    stop: ActivityStop & { id: string },
    payee: CarrierPayee,
    values: DetentionSnapshot,
    actorId: string | null,
    sourceAccessorialId: string | null = null
  ) {
    const payable = await this.accessorials.insert({
      organizationId: delivery.organizationId,
      deliveryId: delivery.id,
      stopId: stop.id,
      kind: "detention",
      party: "payable",
      carrierId: payee.carrierId,
      sourceAccessorialId,
      ...values,
    });

    await this.record(payable, stop, "calculated", actorId);
  }

  private async record(
    accessorial: DeliveryAccessorial,
    stop: ActivityStop,
    action: AccessorialActivityAction,
    actorId: string | null
  ) {
    await this.activity.append(
      accessorialActivity(accessorial, stop, {
        action,
        actorId,
        note: null,
        occurredAt: new Date(),
      })
    );
  }
}
