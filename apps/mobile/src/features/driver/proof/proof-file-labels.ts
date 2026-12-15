import type { ProofFileKind } from "@roadvant/shared/proof-of-delivery";

import type { ProofUpload } from "../tracking/storage/proof-upload-store";

export const PROOF_FILE_KIND_LABELS: Record<ProofFileKind, string> = {
  bol_photo: "BOL",
  cargo_photo: "Cargo",
  exception_photo: "Exception",
  signature: "Signature",
  lumper_receipt: "Lumper",
};

export const UPLOAD_STATUS_LABELS: Record<
  ProofUpload["status"],
  { label: string; tone: "neutral" | "success" | "warning" | "danger" }
> = {
  pending: { label: "Waiting", tone: "neutral" },
  uploading: { label: "Uploading", tone: "neutral" },
  failed: { label: "Retrying", tone: "warning" },
  uploaded: { label: "Uploaded", tone: "success" },
  rejected: { label: "Not accepted", tone: "danger" },
};
