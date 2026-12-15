import { offsetByHours } from "@/common/utils/date";
import {
  deliveryActivityEvents,
  deliveryCustomerNotices,
} from "@/core/database/schemas";
import { stopLabelFor } from "@/deliveries/activity/activity-event";
import type { ActivityDetails } from "@/deliveries/activity/activity.schema";

import { graphLookups, offsetByMinutes } from "./seeded-graph";
import type { SeededGraph, SeedTx } from "./seeded-graph";

/**
 * The live load's receiver was told it runs late: one delay notice, with
 * its activity event, so the load page shows the customer as told.
 */
export async function seedCustomerNotices(tx: SeedTx, graph: SeededGraph) {
  const { deliveryByLoad, stopsOf } = graphLookups(graph);
  const live = deliveryByLoad("primary", "CRF-10484");
  const dropoff = stopsOf(live.id).at(-1);

  if (!dropoff) {
    throw new Error("The live load lost its drop-off");
  }

  const sentAt = offsetByMinutes(graph.now, -20);
  const etaAt = offsetByHours(graph.now, 1);
  const recipients = ["victor.alvarez@hearthland-retail.test"];
  const stopLabel = stopLabelFor(dropoff);

  const [notice] = await tx
    .insert(deliveryCustomerNotices)
    .values({
      organizationId: live.organizationId,
      deliveryId: live.id,
      stopId: dropoff.id,
      stopLabel,
      etaAt,
      minutesAfterWindow: 45,
      recipients,
      message:
        "Traffic on I-55 near Springfield. We will update you if it changes.",
      includedTrackingLink: false,
      sentBy: graph.actors.broker.id,
      sentAt,
    })
    .returning({ id: deliveryCustomerNotices.id });

  if (!notice) {
    throw new Error("Seeding the delay notice returned no row");
  }

  await tx.insert(deliveryActivityEvents).values({
    id: `customer-notice:${notice.id}`,
    deliveryId: live.id,
    actorId: graph.actors.broker.id,
    occurredAt: sentAt,
    details: {
      kind: "customer_notice",
      noticeId: notice.id,
      stopId: dropoff.id,
      stopLabel,
      etaAt: etaAt.toISOString(),
      minutesAfterWindow: 45,
      recipients,
    } satisfies ActivityDetails,
  });

  return 1;
}
