import { OrganizationDateTime } from "@/components/app/organization-time";
import { Badge } from "@/components/ui/badge";

import type { DeliveryProofStop, ProofFile } from "./proof-labels";
import {
  describeMissingRequirements,
  PROOF_FILE_KIND_LABELS,
  PROOF_OUTCOMES,
} from "./proof-labels";

type StopProofItemProps = {
  /** "Pickup · Acme Warehouse": the item's heading, and the name of its files. */
  stopName: string;
  stopProof: DeliveryProofStop;
  onOpenFile: (files: ProofFile[], index: number) => void;
};

/** One stop's proof: requirement status, the driver's record and its files. */
export function StopProofItem({
  stopName,
  stopProof,
  onOpenFile,
}: StopProofItemProps) {
  const { files, missingRequirements, proof, role } = stopProof;
  const hasEvidence = proof !== null || files.length > 0;

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{stopName}</h3>
        <RequirementBadge
          hasEvidence={hasEvidence}
          missing={missingRequirements}
          required={role !== "other"}
        />
      </div>

      {proof ? (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          <ProofField label="Outcome">
            <Badge variant={PROOF_OUTCOMES[proof.outcome].variant}>
              {PROOF_OUTCOMES[proof.outcome].label}
            </Badge>
          </ProofField>
          <ProofField label="Receiver">{proof.receiverName ?? "—"}</ProofField>
          {role === "pickup" || proof.sealNumber ? (
            <ProofField label="Seal">{proof.sealNumber ?? "—"}</ProofField>
          ) : null}
          <ProofField label="Captured">
            <OrganizationDateTime value={proof.capturedAt} />
          </ProofField>
          {proof.note ? (
            <div className="col-span-full grid gap-0.5">
              <dt className="text-muted-foreground text-xs">Note</dt>
              <dd className="whitespace-pre-line">{proof.note}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {files.length > 0 ? (
        <ul
          className="flex flex-wrap gap-2"
          aria-label={`Files for ${stopName}`}
        >
          {files.map((file, index) => (
            <li key={file.id}>
              <button
                aria-label={`Open ${PROOF_FILE_KIND_LABELS[file.kind]} ${index + 1}`}
                className="group focus-visible:ring-ring/50 grid gap-1 rounded-md text-left outline-none focus-visible:ring-2"
                onClick={() => onOpenFile(files, index)}
                type="button"
              >
                <img
                  alt=""
                  className={
                    file.kind === "signature"
                      ? "size-20 rounded-md border bg-white object-contain p-1 group-hover:opacity-90"
                      : "bg-muted size-20 rounded-md border object-cover group-hover:opacity-90"
                  }
                  loading="lazy"
                  src={file.url}
                />
                <span className="text-muted-foreground text-xs">
                  {PROOF_FILE_KIND_LABELS[file.kind]}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {hasEvidence ? null : (
        <p className="text-muted-foreground text-sm">No proof captured.</p>
      )}
    </div>
  );
}

type ProofFieldProps = { label: string; children: React.ReactNode };

function ProofField({ label, children }: ProofFieldProps) {
  return (
    <div className="grid min-w-0 gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="truncate">{children}</dd>
    </div>
  );
}

type RequirementBadgeProps = {
  required: boolean;
  hasEvidence: boolean;
  missing: DeliveryProofStop["missingRequirements"];
};

function RequirementBadge({
  required,
  hasEvidence,
  missing,
}: RequirementBadgeProps) {
  if (missing.length > 0) {
    return (
      <Badge variant="warning">{describeMissingRequirements(missing)}</Badge>
    );
  }

  if (required) {
    return <Badge variant="success">Complete</Badge>;
  }

  return hasEvidence ? null : <Badge variant="outline-muted">Optional</Badge>;
}
