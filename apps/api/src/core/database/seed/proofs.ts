import { randomUUID } from "node:crypto";

import type {
  ProofFileKind,
  ProofOutcome,
} from "@roadvant/shared/proof-of-delivery";

import { stopProofFiles, stopProofs } from "@/core/database/schemas";
import type { Delivery, DeliveryStop } from "@/core/database/schemas";

import { seedLumperCharges } from "./lumpers";
import type { LumperReceipt } from "./lumpers";
import { graphLookups, offsetByMinutes } from "./seeded-graph";
import type { SeededGraph, SeedStoredObject, SeedTx } from "./seeded-graph";
import { placeholderFile } from "./storage";

type StopException = { outcome: Exclude<ProofOutcome, "clean">; note: string };

/** Recently completed loads left without full POD, so Needs attention flags them. */
const MISSING_PROOF = new Set(["CRF-10543"]);
const PICKUP_PROOF_ONLY = new Set(["CRF-10307"]);

const FINAL_DROP_EXCEPTIONS = new Map<string, StopException>([
  [
    "CRF-10308",
    {
      outcome: "damaged",
      note: "Two pallets crushed on the top tier; receiver noted it on the BOL.",
    },
  ],
  [
    "CRF-10310",
    {
      outcome: "short",
      note: "Received 24 of 26 pallets. Shipper count disputed, photos attached.",
    },
  ],
]);

const RECEIVER_NAMES = [
  "Victor Alvarez",
  "Mei Tanaka",
  "Sam Whitaker",
  "Lena Kowalski",
];

/** Loads whose driver reported a lumper receipt at the final drop-off. */
const LUMPER_LOADS = new Set(["CRF-10485", "CRF-10302"]);

type PlannedFile = {
  stop: DeliveryStop;
  kind: ProofFileKind;
  uploaded: boolean;
  createdAt: Date;
};

function stopFiles(
  stop: DeliveryStop,
  finalDropoff: boolean,
  exception: StopException | undefined,
  capturedAt: Date
): PlannedFile[] {
  const kinds: ProofFileKind[] = finalDropoff
    ? ["bol_photo", "signature", "cargo_photo"]
    : ["bol_photo"];

  if (exception) {
    kinds.push("exception_photo");
  }

  return kinds.map((kind) => ({
    stop,
    kind,
    uploaded: true,
    createdAt: offsetByMinutes(capturedAt, 1),
  }));
}

function plannedProofs(graph: SeededGraph) {
  const { stopsOf, assignmentOf } = graphLookups(graph);

  const withDriver = graph.deliveries.flatMap((delivery) => {
    const assignment = assignmentOf(delivery.id);

    return assignment?.matchedUserId
      ? [{ delivery, assignment, driverId: assignment.matchedUserId }]
      : [];
  });

  return withDriver.flatMap(({ delivery, assignment, driverId }) => {
    if (MISSING_PROOF.has(delivery.loadNumber)) {
      return [];
    }

    const stops = stopsOf(delivery.id);
    const last = stops.at(-1);

    return stops.flatMap((stop, index) => {
      const finalDropoff = stop === last && stop.type === "dropoff";

      if (
        !stop.departedAt ||
        (finalDropoff && PICKUP_PROOF_ONLY.has(delivery.loadNumber))
      ) {
        return [];
      }

      const exception = finalDropoff
        ? FINAL_DROP_EXCEPTIONS.get(delivery.loadNumber)
        : undefined;

      const capturedAt = offsetByMinutes(stop.departedAt, -5);

      return [
        {
          delivery,
          stop,
          requestId: assignment.id,
          driverId,
          finalDropoff,
          proof: {
            stopId: stop.id,
            deliveryId: delivery.id,
            requestId: assignment.id,
            outcome: exception?.outcome ?? ("clean" as const),
            receiverName: finalDropoff
              ? (RECEIVER_NAMES[index % RECEIVER_NAMES.length] ?? null)
              : null,
            // The seal applied at pickup, checked intact at delivery.
            sealNumber: `SL-${delivery.loadNumber.slice(-5)}`,
            note: exception?.note ?? null,
            capturedBy: driverId,
            capturedAt,
            createdAt: offsetByMinutes(capturedAt, 1),
            updatedAt: offsetByMinutes(capturedAt, 1),
          },
          files: stopFiles(stop, finalDropoff, exception, capturedAt),
        },
      ];
    });
  });
}

function objectKey(delivery: Delivery, stopId: string, fileId: string) {
  return `proof-of-delivery/${delivery.organizationId}/${delivery.id}/${stopId}/${fileId}.jpg`;
}

/**
 * The driver's proof of delivery for every departed stop on loads they hold:
 * the BOL photo at each pickup; the signed BOL, signature, cargo photo and
 * receiver at the final drop-off. Two loads record exceptions, two are
 * missing proof, a photo on CRF-10484 is still uploading, and two drop-offs
 * carry a lumper receipt with its charge.
 */
export async function seedProofs(tx: SeedTx, graph: SeededGraph) {
  const proofs = plannedProofs(graph);
  const photo = placeholderFile("photo");
  const storedObjects: SeedStoredObject[] = [];
  const receipts: LumperReceipt[] = [];

  const files = proofs.flatMap(
    ({
      delivery,
      stop,
      requestId,
      driverId,
      finalDropoff,
      files: planned,
      proof,
    }) => {
      const allFiles: PlannedFile[] = [...planned];

      if (finalDropoff && LUMPER_LOADS.has(delivery.loadNumber)) {
        allFiles.push({
          stop,
          kind: "lumper_receipt",
          uploaded: true,
          createdAt: proof.createdAt,
        });
      }

      // The phone kept one cargo photo queued until it had signal again.
      if (delivery.loadNumber === "CRF-10484" && stop.type === "pickup") {
        allFiles.push({
          stop,
          kind: "cargo_photo",
          uploaded: false,
          createdAt: offsetByMinutes(graph.now, -10),
        });
      }

      return allFiles.map((file) => {
        const id = randomUUID();
        const key = objectKey(delivery, stop.id, id);

        if (file.uploaded) {
          storedObjects.push({ key, content: "photo" });
        }

        if (file.kind === "lumper_receipt") {
          receipts.push({
            fileId: id,
            delivery,
            stop,
            driverId,
            reportedAt: file.createdAt,
          });
        }

        return {
          id,
          stopId: stop.id,
          deliveryId: delivery.id,
          requestId,
          kind: file.kind,
          contentType: photo.contentType,
          byteSize: photo.bytes.length,
          objectKey: key,
          status: file.uploaded ? ("uploaded" as const) : ("pending" as const),
          uploadedBy: driverId,
          createdAt: file.createdAt,
          uploadedAt: file.uploaded ? offsetByMinutes(file.createdAt, 1) : null,
        };
      });
    }
  );

  if (proofs.length > 0) {
    await tx.insert(stopProofs).values(proofs.map(({ proof }) => proof));
    await tx.insert(stopProofFiles).values(files);
  }

  const lumpers = await seedLumperCharges(tx, graph, receipts);

  return { proofs: proofs.length, files: files.length, lumpers, storedObjects };
}
