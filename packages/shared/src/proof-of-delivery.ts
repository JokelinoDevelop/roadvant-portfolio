/**
 * Proof of delivery (POD) vocabulary and requirement rules. The API, the
 * driver app and the broker app all read these so the rule a driver is held to
 * and the rule a broker is warned about cannot drift.
 */

export const PROOF_OUTCOMES = ["clean", "damaged", "short", "refused"] as const;

export type ProofOutcome = (typeof PROOF_OUTCOMES)[number];

export const PROOF_FILE_KINDS = [
  "bol_photo",
  "cargo_photo",
  "signature",
  "exception_photo",
  /** A paid unloading service's receipt; it also creates a lumper accessorial. */
  "lumper_receipt",
] as const;

export type ProofFileKind = (typeof PROOF_FILE_KINDS)[number];

/** The phone converts every capture to JPEG before uploading it. */
export const PROOF_FILE_CONTENT_TYPE = "image/jpeg";

export const MAX_PROOF_FILE_BYTES = 10 * 1024 * 1024;

/** Pending and uploaded files together, so abandoned uploads count until cleanup. */
export const MAX_PROOF_FILES_PER_STOP = 20;

export const MAX_PROOF_TEXT_LENGTH = 200;

export const MAX_PROOF_NOTE_LENGTH = 2000;

/**
 * - `pickup`: every pickup needs a photo of the bill of lading (BOL).
 * - `final_dropoff`: the last stop of the plan, when it is a drop-off, needs
 *   the signed BOL photo and the receiver's name. It is the POD carriers are
 *   paid against.
 * - `other`: intermediate drop-offs; proof is optional.
 */
export type ProofStopRole = "pickup" | "final_dropoff" | "other";

export type ProofRequirement = "bol_photo" | "receiver_name" | "exception_note";

type OrderedStop = { id: string; type: "pickup" | "dropoff" };

/** The role of `stopId` within the delivery's current stops, in plan order. */
export function proofStopRole(
  orderedStops: readonly OrderedStop[],
  stopId: string
): ProofStopRole {
  const index = orderedStops.findIndex((stop) => stop.id === stopId);
  const stop = orderedStops[index];

  if (stop?.type === "pickup") {
    return "pickup";
  }

  if (stop?.type === "dropoff" && index === orderedStops.length - 1) {
    return "final_dropoff";
  }

  return "other";
}

type ProofEvidence = {
  hasBolPhoto: boolean;
  receiverName: string | null;
  outcome: ProofOutcome | null;
  note: string | null;
};

/** What a stop's proof still lacks; empty when the stop's POD is complete. */
export function missingProofRequirements(
  role: ProofStopRole,
  evidence: ProofEvidence
): ProofRequirement[] {
  const missing: ProofRequirement[] = [];

  if (
    (role === "pickup" || role === "final_dropoff") &&
    !evidence.hasBolPhoto
  ) {
    missing.push("bol_photo");
  }

  if (role === "final_dropoff" && !evidence.receiverName?.trim()) {
    missing.push("receiver_name");
  }

  if (
    evidence.outcome !== null &&
    evidence.outcome !== "clean" &&
    !evidence.note?.trim()
  ) {
    missing.push("exception_note");
  }

  return missing;
}
