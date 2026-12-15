import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import {
  canApplyAccessorialAction,
  detentionAmountCents,
} from "@roadvant/shared/accessorials";
import type { AccessorialAction } from "@roadvant/shared/accessorials";

import type {
  DeliveryAccessorial,
  DeliveryAccessorialInsert,
} from "@/core/database/schemas";

import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import { accessorialActivity } from "./accessorial-activity";
import type { AccessorialActivityAction } from "./accessorial-activity";
import {
  AccessorialActionNotAllowedException,
  AccessorialMinutesNotApplicableException,
  AccessorialNotFoundException,
} from "./accessorials.exceptions";
import { AccessorialsRepository } from "./accessorials.repository";
import { CarrierDetentionService } from "./detention/carrier-detention.service";
import type {
  AccessorialDecision,
  AdjustAccessorial,
} from "./dto/accessorial-decision.dto";

type DecisionScope = {
  organizationId: string;
  deliveryId: string;
  accessorialId: string;
  actorId: string;
};

const ACTIVITY_FOR_ACTION = {
  approve: "approved",
  waive: "waived",
  adjust: "adjusted",
  bill: "billed",
  mark_paid: "paid",
} as const satisfies Record<AccessorialAction, AccessorialActivityAction>;

/**
 * Broker review of a delivery's accessorial charges. Callers have proven
 * `accessorial:decide` or `accessorial:settle` in the active organization; the delivery and charge are
 * looked up within it, so another organization's ids look missing. Each
 * decision locks the delivery first, like milestone writes, so it cannot
 * interleave with an automatic recalculation of the same charge. Approving
 * the customer's detention on a load with a carrier also creates the
 * detention owed to the carrier, in the same transaction.
 */
@Injectable()
export class AccessorialDecisionsService {
  constructor(
    private readonly accessorials: AccessorialsRepository,
    private readonly activity: ActivityWriterRepository,
    private readonly carrierDetention: CarrierDetentionService
  ) {}

  approve(scope: DecisionScope, decision: AccessorialDecision) {
    return this.decide(scope, "approve", decision.note, (now) => ({
      status: "approved",
      decidedBy: scope.actorId,
      decidedAt: now,
      ...noteChange(decision.note),
    }));
  }

  waive(scope: DecisionScope, decision: AccessorialDecision) {
    return this.decide(scope, "waive", decision.note, (now) => ({
      status: "waived",
      decidedBy: scope.actorId,
      decidedAt: now,
      ...noteChange(decision.note),
    }));
  }

  bill(scope: DecisionScope, decision: AccessorialDecision) {
    return this.decide(scope, "bill", decision.note, (now) => ({
      status: "billed",
      decidedBy: scope.actorId,
      decidedAt: now,
      ...noteChange(decision.note),
    }));
  }

  /** Settle an approved payable with the carrier; paid charges are final. */
  markPaid(scope: DecisionScope, decision: AccessorialDecision) {
    return this.decide(scope, "mark_paid", decision.note, (now) => ({
      status: "paid",
      decidedBy: scope.actorId,
      decidedAt: now,
      ...noteChange(decision.note),
    }));
  }

  /**
   * Change the billable minutes (detention: the amount follows from the
   * snapshotted rate) or the amount. Keeps the status; automatic
   * recalculation never touches an adjusted charge again.
   */
  adjust(scope: DecisionScope, adjustment: AdjustAccessorial) {
    return this.decide(
      scope,
      "adjust",
      adjustment.note,
      (now, accessorial) => ({
        ...adjustedAmount(accessorial, adjustment),
        note: adjustment.note,
        adjustedBy: scope.actorId,
        adjustedAt: now,
      })
    );
  }

  @Transactional()
  private async decide(
    scope: DecisionScope,
    action: AccessorialAction,
    note: string | null,
    changesFor: (
      now: Date,
      accessorial: DeliveryAccessorial
    ) => Partial<DeliveryAccessorialInsert>
  ) {
    const delivery = await this.accessorials.lockDelivery(
      scope.organizationId,
      scope.deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    const accessorial = await this.accessorials.findForUpdate(
      scope.deliveryId,
      scope.accessorialId
    );

    if (!accessorial) {
      throw new AccessorialNotFoundException();
    }

    if (
      !canApplyAccessorialAction(accessorial.party, accessorial.status, action)
    ) {
      throw new AccessorialActionNotAllowedException(
        action,
        accessorial.party,
        accessorial.status
      );
    }

    const now = new Date();

    const updated = await this.accessorials.update(
      accessorial.id,
      changesFor(now, accessorial)
    );

    const stop = await this.accessorials.findStopLabel(updated.stopId);

    await this.activity.append(
      accessorialActivity(updated, stop, {
        action: ACTIVITY_FOR_ACTION[action],
        actorId: scope.actorId,
        note,
        occurredAt: now,
      })
    );

    if (action === "approve") {
      await this.carrierDetention.createPayableFor(updated, scope.actorId);
    }

    return updated;
  }
}

/** A decision's note replaces the previous one only when given. */
function noteChange(note: string | null) {
  return note === null ? {} : { note };
}

function adjustedAmount(
  accessorial: DeliveryAccessorial,
  { minutes, amountCents }: AdjustAccessorial
) {
  if (minutes === undefined) {
    return { amountCents };
  }

  if (accessorial.kind !== "detention" || accessorial.rateCents === null) {
    throw new AccessorialMinutesNotApplicableException();
  }

  return {
    minutes,
    amountCents: detentionAmountCents(minutes, accessorial.rateCents),
  };
}
