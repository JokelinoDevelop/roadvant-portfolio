import { offsetByHours } from "@/common/utils/date";
import {
  deliveryAccessorials,
  deliveryActivityEvents,
  organizationAccessorialSettings,
} from "@/core/database/schemas";
import type {
  DeliveryAccessorialInsert,
  Delivery,
  DeliveryStop,
} from "@/core/database/schemas";
import { accessorialActivity } from "@/deliveries/accessorials/accessorial-activity";
import {
  carrierDetentionRules,
  hasOwnTerms,
} from "@/deliveries/accessorials/detention/carrier-payee";
import { resolveDetentionRules } from "@/deliveries/accessorials/detention/detention-calculation";
import { planDetentionSync } from "@/deliveries/accessorials/detention/detention-sync-plan";

import {
  reviewedColumns,
  reviewEvents,
  reviewFor,
} from "./accessorial-reviews";
import type { SeedCustomers } from "./customers";
import type { SeededGraph, SeedTx } from "./seeded-graph";

/** $75 an hour after two hours free: a common dry-van detention agreement. */
const PRIMARY_DETENTION_DEFAULTS = {
  currency: "USD",
  detentionFreeMinutes: 120,
  detentionRateCents: 7500,
  detentionRoundingMinutes: 15,
};

type PlannedCharge = {
  row: DeliveryAccessorialInsert;
  calculatedCents: number;
};

function detentionRows(
  delivery: Delivery,
  stop: DeliveryStop,
  customers: Pick<SeedCustomers, "detentionTermsFor">
): DeliveryAccessorialInsert[] {
  const rules = resolveDetentionRules(
    PRIMARY_DETENTION_DEFAULTS,
    customers.detentionTermsFor(delivery.customerId)
  );

  const base = {
    organizationId: delivery.organizationId,
    deliveryId: delivery.id,
    stopId: stop.id,
    kind: "detention" as const,
  };

  const rows: DeliveryAccessorialInsert[] = [];
  const plan = planDetentionSync(null, stop, rules);

  if (plan.action === "create") {
    rows.push({ ...base, ...plan.values });
  }

  const terms = {
    detentionFreeMinutes: delivery.carrierDetentionFreeMinutes,
    detentionRateCents: delivery.carrierDetentionRateCents,
  };

  if (delivery.carrierId && hasOwnTerms(terms)) {
    const payablePlan = planDetentionSync(
      null,
      stop,
      carrierDetentionRules(rules, terms)
    );

    if (payablePlan.action === "create") {
      rows.push({
        ...base,
        party: "payable",
        carrierId: delivery.carrierId,
        ...payablePlan.values,
      });
    }
  }

  return rows;
}

/**
 * Configures detention for the primary tenant and records each departed
 * stop's detention exactly as the milestone write would, through the same
 * rules: the customer's charge (under that customer's own terms when it has
 * them), and what a carrier booked with its own terms is owed (its assigned
 * driver covered the whole seeded trip). Some completed loads then carry the
 * broker's review: approved, billed or paid, adjusted, or waived; older
 * history is settled, and only recent charges wait for review.
 */
export async function seedAccessorials(
  tx: SeedTx,
  graph: SeededGraph,
  customers: Pick<SeedCustomers, "detentionTermsFor">
) {
  const { actors } = graph;
  const organizationId = actors.organizations.primary;

  await tx.insert(organizationAccessorialSettings).values({
    organizationId,
    updatedBy: actors.broker.id,
    ...PRIMARY_DETENTION_DEFAULTS,
  });

  const planned = graph.stops.flatMap((stop): PlannedCharge[] => {
    const delivery = graph.deliveries.find(
      (candidate) => candidate.id === stop.deliveryId
    );

    if (delivery?.organizationId !== organizationId) {
      return [];
    }

    return detentionRows(delivery, stop, customers).map((row) => {
      const review = reviewFor(
        delivery.loadNumber,
        row.party ?? "receivable",
        delivery.completedAt,
        graph.now
      );

      const approvedAt = offsetByHours(delivery.completedAt ?? graph.now, 2);

      // Calculated when the truck left the stop, as the milestone write does.
      const calculated = {
        ...row,
        createdAt: stop.departedAt ?? graph.now,
        updatedAt: stop.departedAt ?? graph.now,
      };

      return {
        calculatedCents: row.amountCents,
        row: review
          ? {
              ...calculated,
              ...reviewedColumns(review, actors.broker.id, approvedAt),
            }
          : calculated,
      };
    });
  });

  if (planned.length === 0) {
    return 0;
  }

  const inserted = await tx
    .insert(deliveryAccessorials)
    .values(planned.map(({ row }) => row))
    .returning();

  const events = inserted.flatMap((accessorial, index) => {
    const stop = graph.stops.find(
      (candidate) => candidate.id === accessorial.stopId
    );

    const charge = planned[index];

    if (!stop?.departedAt || !charge) {
      throw new Error(`Seeded detention ${accessorial.id} lost its stop`);
    }

    return [
      // The amount as first calculated, before any adjustment.
      accessorialActivity(
        { ...accessorial, amountCents: charge.calculatedCents },
        stop,
        {
          action: "calculated",
          actorId: null,
          note: null,
          occurredAt: stop.departedAt,
        }
      ),
      ...reviewEvents(accessorial, stop),
    ];
  });

  await tx.insert(deliveryActivityEvents).values(events);

  return inserted.length;
}
