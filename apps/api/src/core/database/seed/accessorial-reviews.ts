import type {
  DeliveryAccessorial,
  DeliveryAccessorialInsert,
  DeliveryActivityEventInsert,
  DeliveryStop,
} from "@/core/database/schemas";
import { accessorialActivity } from "@/deliveries/accessorials/accessorial-activity";

import { offsetByMinutes } from "./seeded-graph";

/** An approved charge is invoiced or paid in the next run, three days later. */
const SETTLEMENT_DELAY_MINUTES = 3 * 24 * 60;

type Party = NonNullable<DeliveryAccessorialInsert["party"]>;

type Review = {
  status: "approved" | "waived" | "billed" | "paid";
  /** The broker's corrected amount, set before approving. */
  adjustedAmountCents?: number;
  note?: string;
};

/**
 * The broker's decisions on completed loads whose receiver held the truck,
 * one settlement path each. CRF-10485 stays pending for the review demo.
 */
const DETENTION_REVIEWS = new Map<string, Partial<Record<Party, Review>>>([
  [
    "CRF-10302",
    {
      receivable: { status: "approved" },
      payable: { status: "approved" },
    },
  ],
  [
    "CRF-10303",
    {
      receivable: { status: "billed" },
      payable: { status: "paid" },
    },
  ],
  [
    "CRF-10304",
    {
      payable: { status: "approved" },
      receivable: {
        status: "approved",
        adjustedAmountCents: 7500,
        note: "Receiver confirmed only one hour of the wait was on their dock.",
      },
    },
  ],
  [
    "CRF-10306",
    {
      receivable: {
        status: "waived",
        note: "Waived as a courtesy while the 2027 contract is renewed.",
      },
      payable: {
        status: "waived",
        note: "Waived along with the customer charge, agreed with dispatch.",
      },
    },
  ],
]);

/** A charge on a load completed this long ago has been approved. */
const ROUTINE_APPROVAL_DAYS = 3;
/** ...and this long ago, billed to the customer and paid to the carrier. */
const ROUTINE_SETTLEMENT_DAYS = 10;

/**
 * The broker's decision on a charge: a named scenario's, or the routine one
 * for the age of the load, so only recent charges wait for review.
 */
export function reviewFor(
  loadNumber: string,
  party: Party,
  completedAt: Date | null,
  now: Date
): Review | undefined {
  const named = DETENTION_REVIEWS.get(loadNumber);

  if (named || !completedAt) {
    return named?.[party];
  }

  const ageDays = (now.getTime() - completedAt.getTime()) / 86_400_000;

  if (ageDays >= ROUTINE_SETTLEMENT_DAYS) {
    return { status: party === "payable" ? "paid" : "billed" };
  }

  return ageDays >= ROUTINE_APPROVAL_DAYS ? { status: "approved" } : undefined;
}

function isSettled(status: Review["status"] | DeliveryAccessorial["status"]) {
  return status === "billed" || status === "paid";
}

/**
 * The columns a review leaves on the charge. Billing or paying overwrites the
 * decision time, as the bill and mark-paid actions do.
 */
export function reviewedColumns(
  review: Review,
  brokerId: string,
  approvedAt: Date
): Partial<DeliveryAccessorialInsert> {
  const decidedAt = isSettled(review.status)
    ? offsetByMinutes(approvedAt, SETTLEMENT_DELAY_MINUTES)
    : approvedAt;

  const columns: Partial<DeliveryAccessorialInsert> = {
    status: review.status,
    note: review.note ?? null,
    decidedBy: brokerId,
    decidedAt,
    updatedAt: decidedAt,
  };

  if (review.adjustedAmountCents !== undefined) {
    columns.amountCents = review.adjustedAmountCents;
    columns.adjustedBy = brokerId;
    columns.adjustedAt = offsetByMinutes(approvedAt, -5);
  }

  return columns;
}

/**
 * The broker's timeline entries for a reviewed charge, in the order they
 * happened. Each carries only the note given with that action: the
 * adjustment's reason or the waiver's, never on a plain approval.
 */
export function reviewEvents(
  accessorial: DeliveryAccessorial,
  stop: DeliveryStop
): DeliveryActivityEventInsert[] {
  const { decidedAt, decidedBy, adjustedAt, adjustedBy, status, note } =
    accessorial;

  if (!decidedAt || status === "pending") {
    return [];
  }

  const events: DeliveryActivityEventInsert[] = [];

  if (adjustedAt) {
    events.push(
      accessorialActivity(accessorial, stop, {
        action: "adjusted",
        actorId: adjustedBy,
        note,
        occurredAt: adjustedAt,
      })
    );
  }

  if (status === "waived") {
    events.push(
      accessorialActivity(accessorial, stop, {
        action: "waived",
        actorId: decidedBy,
        note,
        occurredAt: decidedAt,
      })
    );

    return events;
  }

  const settled = isSettled(status);

  events.push(
    accessorialActivity(accessorial, stop, {
      action: "approved",
      actorId: decidedBy,
      note: null,
      occurredAt: settled
        ? offsetByMinutes(decidedAt, -SETTLEMENT_DELAY_MINUTES)
        : decidedAt,
    })
  );

  if (settled) {
    events.push(
      accessorialActivity(accessorial, stop, {
        action: status,
        actorId: decidedBy,
        note: null,
        occurredAt: decidedAt,
      })
    );
  }

  return events;
}
