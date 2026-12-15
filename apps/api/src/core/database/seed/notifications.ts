import { eq } from "drizzle-orm";

import { offsetByHours } from "@/common/utils/date";
import {
  deliveryStops,
  notificationEmailHours,
  notificationPreferences,
  notifications,
} from "@/core/database/schemas";
import { stopLabelFor } from "@/deliveries/activity/activity-event";
import {
  approachingStopNotification,
  arrivalFarFromStopNotification,
  deliveryCompletedNotification,
  proofUploadedNotification,
  stopArrivedNotification,
} from "@/notifications/notification-events";
import type { NotificationEvent } from "@/notifications/notification.schema";

import { graphLookups } from "./seeded-graph";
import type { SeededGraph, SeedTx } from "./seeded-graph";

type SeedNotification = {
  event: NotificationEvent;
  hours: number;
  /** Whether the dispatcher has already opened it; the manager has read none. */
  readByBroker: boolean;
};

/**
 * The primary organization's inbox: CRF-10485 was completed with its proof
 * and Daniel arrived at pickup on CRF-10484. The dispatcher has read the
 * oldest two; the manager none, and has turned off running-late email.
 * Time-based notifications (running late,
 * location lost) come from the detector's first scan of the seeded loads.
 */
export async function seedNotifications(tx: SeedTx, graph: SeededGraph) {
  const { deliveryByLoad, stopsOf } = graphLookups(graph);
  const { actors, now } = graph;
  const enRoute = deliveryByLoad("primary", "CRF-10484");
  const completed = deliveryByLoad("primary", "CRF-10485");
  const [enRoutePickup] = stopsOf(enRoute.id);
  const enRouteDropoff = stopsOf(enRoute.id).at(-1);
  const completedDropoff = stopsOf(completed.id).at(-1);

  if (!enRoutePickup || !enRouteDropoff || !completedDropoff) {
    throw new Error("Seeded notification loads are missing their stops");
  }

  const planned: SeedNotification[] = [
    {
      event: proofUploadedNotification({
        deliveryId: completed.id,
        stopId: completedDropoff.id,
        loadNumber: completed.loadNumber,
        stopLabel: stopLabelFor(completedDropoff),
      }),
      hours: -5.6,
      readByBroker: true,
    },
    {
      event: deliveryCompletedNotification({
        deliveryId: completed.id,
        loadNumber: completed.loadNumber,
      }),
      hours: -5.5,
      readByBroker: true,
    },
    {
      event: stopArrivedNotification({
        deliveryId: enRoute.id,
        stopId: enRoutePickup.id,
        loadNumber: enRoute.loadNumber,
        stopLabel: stopLabelFor(enRoutePickup),
      }),
      hours: -4.3,
      readByBroker: false,
    },
    // Daniel tapped arrival at the pickup while still 5 km out.
    {
      event: arrivalFarFromStopNotification({
        deliveryId: enRoute.id,
        stopId: enRoutePickup.id,
        loadNumber: enRoute.loadNumber,
        stopLabel: stopLabelFor(enRoutePickup),
      }),
      hours: -4.3,
      readByBroker: false,
    },
    {
      event: approachingStopNotification({
        deliveryId: enRoute.id,
        stopId: enRouteDropoff.id,
        loadNumber: enRoute.loadNumber,
        stopLabel: stopLabelFor(enRouteDropoff),
      }),
      hours: -0.2,
      readByBroker: false,
    },
  ];

  await tx
    .update(deliveryStops)
    .set({ arrivalFarFromStopAt: enRoutePickup.arrivedAt })
    .where(eq(deliveryStops.id, enRoutePickup.id));

  const rows = planned.flatMap(({ event, hours, readByBroker }) => {
    const createdAt = offsetByHours(now, hours);

    return [
      {
        recipientUserId: actors.broker.id,
        readAt: readByBroker ? createdAt : null,
      },
      { recipientUserId: actors.manager.id, readAt: null },
    ].map(({ recipientUserId, readAt }) => ({
      organizationId: actors.organizations.primary,
      recipientUserId,
      kind: event.kind,
      deliveryId: event.deliveryId,
      payload: event.payload,
      dedupeKey: event.dedupeKey,
      createdAt,
      readAt,
    }));
  });

  await tx.insert(notifications).values(rows);

  // The manager reads running-late alerts on the board rather than by email.
  await tx.insert(notificationPreferences).values({
    userId: actors.manager.id,
    organizationId: actors.organizations.primary,
    kind: "running_late",
    inApp: true,
    email: false,
  });

  // The broker takes no email outside a weekday, 7 AM to 5 PM.
  await tx.insert(notificationEmailHours).values({
    userId: actors.broker.id,
    organizationId: actors.organizations.primary,
    enabled: true,
    startMinute: 7 * 60,
    endMinute: 17 * 60,
    days: [1, 2, 3, 4, 5],
  });

  return rows.length;
}
