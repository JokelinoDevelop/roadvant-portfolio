import { offsetByHours } from "@/common/utils/date";
import {
  deliveryMessageReads,
  deliveryMessages,
} from "@/core/database/schemas";
import type { DeliveryMessage } from "@/core/database/schemas";

import { graphLookups } from "./seeded-graph";
import type { SeededGraph, SeedTenant, SeedTx } from "./seeded-graph";

type Sender = "broker" | "manager" | "driver";

const READERS = ["broker", "manager", "driver"] as const satisfies Sender[];

/** The side of the thread a participant writes and reads as. */
function roleOf(sender: Sender) {
  return sender === "driver" ? ("driver" as const) : ("broker" as const);
}

type ThreadSpec = {
  tenant: SeedTenant;
  loadNumber: string;
  messages: { from: Sender; hours: number; body: string }[];
  /** How far each side has read, as an index into `messages`; omitted has never opened it. */
  readUpTo: Partial<Record<Sender, number>>;
};

/**
 * Chat between the broker's team and the assigned driver. The dispatcher has
 * an unread reply on CRF-10484; Maya has not seen the check-in on CRF-10542;
 * the completed CRF-10485 thread is fully read and now read-only.
 */
const THREADS: ThreadSpec[] = [
  {
    tenant: "primary",
    loadNumber: "CRF-10484",
    messages: [
      {
        from: "broker",
        hours: -4.4,
        body: "Morning Daniel — pickup number is 48213, gate 3.",
      },
      { from: "driver", hours: -4.35, body: "Got it, 30 out." },
      {
        from: "driver",
        hours: -3,
        body: "Loaded 24 pallets, seal 0045821. Heading to Joliet.",
      },
      {
        from: "manager",
        hours: -2.8,
        body: "Thanks! Receiver confirmed the 06:00 appointment.",
      },
      {
        from: "driver",
        hours: -0.4,
        body: "Traffic near Chattanooga, still on time for the appointment.",
      },
    ],
    readUpTo: { broker: 3, manager: 3, driver: 4 },
  },
  {
    tenant: "primary",
    loadNumber: "CRF-10542",
    messages: [
      {
        from: "driver",
        hours: -3.4,
        body: "At the shipper, they are running behind.",
      },
      {
        from: "broker",
        hours: -0.5,
        body: "Hi Maya, we lost your location. Are you loaded and rolling?",
      },
    ],
    readUpTo: { broker: 1, driver: 0 },
  },
  {
    tenant: "primary",
    loadNumber: "CRF-10485",
    messages: [
      {
        from: "driver",
        hours: -9.5,
        body: "Checked in at receiving, door 14.",
      },
      { from: "driver", hours: -7, body: "Still waiting on a lumper crew." },
      {
        from: "broker",
        hours: -6.9,
        body: "Noted, we'll bill detention. Send the lumper receipt when you have it.",
      },
      {
        from: "driver",
        hours: -5.7,
        body: "Empty and out. Receipt uploaded with the POD.",
      },
      {
        from: "broker",
        hours: -4.5,
        body: "Perfect, thanks Daniel. Load closed.",
      },
    ],
    readUpTo: { broker: 4, driver: 4 },
  },
];

/** Chat threads and read markers, with each side's unread state set up for the demo. */
export async function seedMessages(tx: SeedTx, graph: SeededGraph) {
  const { deliveryByLoad, requireAssignment } = graphLookups(graph);
  const { actors, now } = graph;

  const planned = THREADS.map((thread) => {
    const delivery = deliveryByLoad(thread.tenant, thread.loadNumber);

    const senders: Record<Sender, string> = {
      broker: actors.broker.id,
      manager: actors.manager.id,
      driver: requireAssignment(delivery).matchedUserId,
    };

    return { thread, delivery, senders };
  });

  const inserted = await tx
    .insert(deliveryMessages)
    .values(
      planned.flatMap(({ thread, delivery, senders }) =>
        thread.messages.map((message) => ({
          organizationId: delivery.organizationId,
          deliveryId: delivery.id,
          senderId: senders[message.from],
          senderRole: roleOf(message.from),
          body: message.body,
          createdAt: offsetByHours(now, message.hours),
        }))
      )
    )
    .returning();

  const threadMessages = (deliveryId: string): DeliveryMessage[] =>
    inserted
      .filter((message) => message.deliveryId === deliveryId)
      .toSorted(
        (left, right) => left.createdAt.getTime() - right.createdAt.getTime()
      );

  const reads = planned.flatMap(({ thread, delivery, senders }) => {
    const messages = threadMessages(delivery.id);

    return READERS.flatMap((reader) => {
      const index = thread.readUpTo[reader];

      if (index === undefined) {
        return [];
      }

      const lastRead = messages[index];

      if (!lastRead) {
        throw new Error(
          `Read marker ${index} is outside ${thread.loadNumber}'s thread`
        );
      }

      return [
        {
          organizationId: delivery.organizationId,
          deliveryId: delivery.id,
          userId: senders[reader],
          role: roleOf(reader),
          lastReadMessageId: lastRead.id,
          updatedAt: lastRead.createdAt,
        },
      ];
    });
  });

  await tx.insert(deliveryMessageReads).values(reads);

  return { messages: inserted.length, reads: reads.length };
}
