import { offsetByHours } from "@/common/utils/date";
import {
  deliveryAccessorials,
  deliveryActivityEvents,
} from "@/core/database/schemas";
import type { Delivery, DeliveryStop } from "@/core/database/schemas";
import { accessorialActivity } from "@/deliveries/accessorials/accessorial-activity";

import type { SeededGraph, SeedTx } from "./seeded-graph";

/** A lumper receipt photo the driver uploaded with a stop's proof. */
export type LumperReceipt = {
  fileId: string;
  delivery: Delivery;
  stop: DeliveryStop;
  driverId: string;
  reportedAt: Date;
};

type LumperTerms = {
  amountCents: number;
  paymentNote: string;
  approved: boolean;
};

/** CRF-10485's receipt waits for review; CRF-10302's was approved with the load. */
const LUMPER_TERMS = new Map<string, LumperTerms>([
  [
    "CRF-10485",
    {
      amountCents: 18_500,
      paymentNote: "Paid by Comchek, express code ending 4471.",
      approved: false,
    },
  ],
  [
    "CRF-10302",
    {
      amountCents: 24_000,
      paymentNote: "Paid cash at the receiving window.",
      approved: true,
    },
  ],
]);

/** The lumper charges the drivers' receipts created, billed to the customer. */
export async function seedLumperCharges(
  tx: SeedTx,
  graph: SeededGraph,
  receipts: LumperReceipt[]
) {
  if (receipts.length === 0) {
    return 0;
  }

  const planned = receipts.map((receipt) => {
    const terms = LUMPER_TERMS.get(receipt.delivery.loadNumber);

    if (!terms) {
      throw new Error(`No lumper terms for ${receipt.delivery.loadNumber}`);
    }

    const decidedAt = terms.approved
      ? offsetByHours(receipt.reportedAt, 3)
      : null;

    return {
      organizationId: receipt.delivery.organizationId,
      deliveryId: receipt.delivery.id,
      stopId: receipt.stop.id,
      kind: "lumper" as const,
      status: terms.approved ? ("approved" as const) : ("pending" as const),
      amountCents: terms.amountCents,
      currency: "USD",
      receiptFileId: receipt.fileId,
      paymentNote: terms.paymentNote,
      reportedBy: receipt.driverId,
      decidedBy: decidedAt ? graph.actors.broker.id : null,
      decidedAt,
      createdAt: receipt.reportedAt,
      updatedAt: decidedAt ?? receipt.reportedAt,
    };
  });

  const inserted = await tx
    .insert(deliveryAccessorials)
    .values(planned)
    .returning();

  const events = inserted.flatMap((accessorial, index) => {
    const receipt = receipts[index];

    if (!receipt) {
      throw new Error(`Seeded lumper ${accessorial.id} lost its receipt`);
    }

    const reported = accessorialActivity(accessorial, receipt.stop, {
      action: "reported",
      actorId: receipt.driverId,
      note: null,
      occurredAt: receipt.reportedAt,
    });

    return accessorial.decidedAt
      ? [
          reported,
          accessorialActivity(accessorial, receipt.stop, {
            action: "approved",
            actorId: accessorial.decidedBy,
            note: null,
            occurredAt: accessorial.decidedAt,
          }),
        ]
      : [reported];
  });

  await tx.insert(deliveryActivityEvents).values(events);

  return inserted.length;
}
