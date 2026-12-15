import {
  deliveryActivityEvents,
  deliveryCheckIns,
} from "@/core/database/schemas";

import { graphLookups, offsetByMinutes } from "./seeded-graph";
import type { SeededGraph, SeedTx } from "./seeded-graph";

const ANSWER_NOTE = "30-minute break, back on the road by the top of the hour.";

/**
 * Driver check-ins: Lucas, parked en route on CRF-10552 and running late,
 * answered the scan's check-in ten minutes ago, so the dispatcher sees his
 * answer beside the delay without calling.
 */
export async function seedCheckIns(tx: SeedTx, graph: SeededGraph) {
  const { deliveryByLoad, requireAssignment } = graphLookups(graph);
  const delivery = deliveryByLoad("primary", "CRF-10552");
  const assignment = requireAssignment(delivery);
  const requestedAt = offsetByMinutes(graph.now, -14);
  const answeredAt = offsetByMinutes(graph.now, -10);

  const [checkIn] = await tx
    .insert(deliveryCheckIns)
    .values({
      organizationId: delivery.organizationId,
      deliveryId: delivery.id,
      requestId: assignment.id,
      driverId: assignment.matchedUserId,
      trigger: "running_late",
      state: "answered",
      requestedAt,
      expiresAt: offsetByMinutes(requestedAt, 10),
      answeredAt,
      answer: "stopped_break",
      delayMinutes: 30,
      note: ANSWER_NOTE,
    })
    .returning({ id: deliveryCheckIns.id });

  if (!checkIn) {
    throw new Error("Seeded check-in was not inserted");
  }

  await tx.insert(deliveryActivityEvents).values([
    {
      id: `check-in:${checkIn.id}:requested`,
      deliveryId: delivery.id,
      actorId: null,
      occurredAt: requestedAt,
      details: {
        kind: "check_in",
        checkInId: checkIn.id,
        action: "requested",
        trigger: "running_late",
        answer: null,
        delayMinutes: null,
      },
    },
    {
      id: `check-in:${checkIn.id}:answered`,
      deliveryId: delivery.id,
      actorId: assignment.matchedUserId,
      occurredAt: answeredAt,
      details: {
        kind: "check_in",
        checkInId: checkIn.id,
        action: "answered",
        trigger: "running_late",
        answer: "stopped_break",
        delayMinutes: 30,
      },
    },
  ]);

  return 1;
}
