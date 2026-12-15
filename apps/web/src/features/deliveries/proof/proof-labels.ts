import type { DeliveryProofResponseDtoOutput } from "@roadvant/api-client";

import type { BadgeVariant } from "@/components/ui/badge";

export type DeliveryProofStop = DeliveryProofResponseDtoOutput["stops"][number];

export type ProofFile = DeliveryProofStop["files"][number];

type ProofOutcome = NonNullable<DeliveryProofStop["proof"]>["outcome"];

type ProofRequirement = DeliveryProofStop["missingRequirements"][number];

export const PROOF_FILE_KIND_LABELS: Record<ProofFile["kind"], string> = {
  bol_photo: "BOL",
  cargo_photo: "Cargo",
  exception_photo: "Exception",
  signature: "Signature",
  lumper_receipt: "Lumper receipt",
};

export const PROOF_OUTCOMES: Record<
  ProofOutcome,
  { label: string; variant: BadgeVariant }
> = {
  clean: { label: "Clean", variant: "success" },
  damaged: { label: "Damaged", variant: "destructive" },
  refused: { label: "Refused", variant: "destructive" },
  short: { label: "Short", variant: "warning" },
};

const REQUIREMENT_LABELS: Record<ProofRequirement, string> = {
  bol_photo: "BOL photo",
  exception_note: "exception note",
  receiver_name: "receiver name",
};

/** "Missing BOL photo and receiver name". */
export function describeMissingRequirements(missing: ProofRequirement[]) {
  const labels = missing.map((requirement) => REQUIREMENT_LABELS[requirement]);

  return `Missing ${new Intl.ListFormat("en-US").format(labels)}`;
}
