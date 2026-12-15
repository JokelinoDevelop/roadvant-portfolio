import { randomUUID } from "node:crypto";

import type { DeliveryDocumentKind } from "@roadvant/shared/delivery-documents";

import {
  deliveryActivityEvents,
  deliveryDocuments,
} from "@/core/database/schemas";
import type {
  Delivery,
  DeliveryActivityEventInsert,
  DeliveryDocument,
} from "@/core/database/schemas";
import type { ActivityDetails } from "@/deliveries/activity/activity.schema";
import { documentActivityId } from "@/deliveries/documents/delivery-document-activity";

import { graphLookups, offsetByMinutes } from "./seeded-graph";
import type { SeededGraph, SeedStoredObject, SeedTx } from "./seeded-graph";
import { placeholderFile } from "./storage";

type PlannedDocument = {
  delivery: Delivery;
  kind: DeliveryDocumentKind;
  displayName: string;
  content: SeedStoredObject["content"];
  visibleToDriver: boolean;
  /** When the upload finished; null while it is still in progress. */
  uploadedAt: Date | null;
  createdAt: Date;
  deletedAt?: Date;
};

function uploaded(
  delivery: Delivery,
  kind: DeliveryDocumentKind,
  displayName: string,
  at: Date,
  options: { visibleToDriver: boolean; content?: SeedStoredObject["content"] }
): PlannedDocument {
  return {
    delivery,
    kind,
    displayName,
    content: options.content ?? "document",
    visibleToDriver: options.visibleToDriver,
    uploadedAt: at,
    createdAt: offsetByMinutes(at, -1),
  };
}

/** The paperwork every booked load carries: the rate confirmation, then BOL and invoice once delivered. */
function standardDocuments(graph: SeededGraph): PlannedDocument[] {
  const { assignmentOf } = graphLookups(graph);

  return graph.deliveries.flatMap((delivery) => {
    const assignment = assignmentOf(delivery.id);

    if (!delivery.carrierId || !assignment) {
      return [];
    }

    const documents = [
      uploaded(
        delivery,
        "rate_confirmation",
        `${delivery.loadNumber} rate confirmation.pdf`,
        offsetByMinutes(assignment.sentAt, -10),
        { visibleToDriver: true }
      ),
    ];

    if (delivery.status === "completed" && delivery.completedAt) {
      documents.push(
        uploaded(
          delivery,
          "bill_of_lading",
          `${delivery.loadNumber} signed BOL.pdf`,
          offsetByMinutes(delivery.completedAt, 15),
          {
            visibleToDriver: true,
          }
        )
      );

      if (delivery.rateCents !== null) {
        documents.push(
          uploaded(
            delivery,
            "invoice",
            `Invoice ${delivery.loadNumber}.pdf`,
            offsetByMinutes(delivery.completedAt, 30),
            {
              visibleToDriver: false,
            }
          )
        );
      }
    }

    return documents;
  });
}

/** CRF-10485 also has a lumper receipt, a superseded upload removed, and one still uploading. */
function namedDocuments(graph: SeededGraph): PlannedDocument[] {
  const { deliveryByLoad } = graphLookups(graph);
  const delivery = deliveryByLoad("primary", "CRF-10485");
  const { now } = graph;

  return [
    uploaded(
      delivery,
      "receipt",
      "Lumper receipt — Joliet receiving.jpg",
      offsetByMinutes(now, -5.5 * 60),
      {
        visibleToDriver: false,
        content: "photo",
      }
    ),
    {
      ...uploaded(
        delivery,
        "rate_confirmation",
        "CRF-10485 rate confirmation (old rate).pdf",
        offsetByMinutes(now, -75 * 60),
        {
          visibleToDriver: false,
        }
      ),
      deletedAt: offsetByMinutes(now, -74 * 60),
    },
    {
      delivery,
      kind: "other",
      displayName: "Detention backup — gate log.pdf",
      content: "document",
      visibleToDriver: false,
      uploadedAt: null,
      createdAt: offsetByMinutes(now, -5),
    },
  ];
}

function documentActivity(
  document: DeliveryDocument,
  action: "uploaded" | "deleted",
  occurredAt: Date
): DeliveryActivityEventInsert {
  return {
    id: documentActivityId(document.id, action),
    deliveryId: document.deliveryId,
    actorId: action === "deleted" ? document.deletedBy : document.uploadedBy,
    occurredAt,
    details: {
      kind: "document",
      documentId: document.id,
      displayName: document.displayName,
      documentKind: document.kind,
      action,
    } satisfies ActivityDetails,
  };
}

/** Broker paperwork on booked loads, with each upload and deletion on the timeline. */
export async function seedDocuments(tx: SeedTx, graph: SeededGraph) {
  const planned = [...standardDocuments(graph), ...namedDocuments(graph)];
  const storedObjects: SeedStoredObject[] = [];
  const brokerId = graph.actors.broker.id;

  const rows = planned.map((document) => {
    const id = randomUUID();
    const { delivery } = document;
    const storageKey = `delivery-documents/${delivery.organizationId}/${delivery.id}/${id}`;
    const file = placeholderFile(document.content);

    if (document.uploadedAt) {
      storedObjects.push({ key: storageKey, content: document.content });
    }

    return {
      id,
      organizationId: delivery.organizationId,
      deliveryId: delivery.id,
      kind: document.kind,
      displayName: document.displayName,
      contentType: file.contentType,
      byteSize: file.bytes.length,
      storageKey,
      status: document.uploadedAt
        ? ("uploaded" as const)
        : ("pending" as const),
      visibleToDriver: document.visibleToDriver,
      uploadedBy: brokerId,
      uploadedAt: document.uploadedAt,
      deletedAt: document.deletedAt ?? null,
      deletedBy: document.deletedAt ? brokerId : null,
      createdAt: document.createdAt,
      updatedAt:
        document.deletedAt ?? document.uploadedAt ?? document.createdAt,
    };
  });

  const inserted = await tx.insert(deliveryDocuments).values(rows).returning();

  const events = inserted.flatMap((document) => [
    ...(document.uploadedAt
      ? [documentActivity(document, "uploaded", document.uploadedAt)]
      : []),
    ...(document.deletedAt
      ? [documentActivity(document, "deleted", document.deletedAt)]
      : []),
  ]);

  await tx.insert(deliveryActivityEvents).values(events);

  return { documents: inserted.length, storedObjects };
}
