import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";

import { OrganizationDateTime } from "@/components/app/organization-time";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

import type { ProofFile } from "./proof-labels";
import { PROOF_FILE_KIND_LABELS } from "./proof-labels";

export type ProofLightboxPayload = {
  files: ProofFile[];
  startIndex: number;
  stopName: string;
};

type ProofLightboxProps = {
  open: boolean;
  payload: ProofLightboxPayload | null;
  onOpenChange: (open: boolean) => void;
  onOpenChangeComplete: (open: boolean) => void;
};

/** Full-size view of one stop's proof files, stepping through them in order. */
export function ProofLightbox({
  open,
  payload,
  onOpenChange,
  onOpenChangeComplete,
}: ProofLightboxProps) {
  return (
    <Dialog
      onOpenChange={onOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      open={open}
    >
      <DialogContent className="sm:max-w-3xl">
        {payload ? (
          <LightboxBody
            // A new opening starts at the file that was clicked.
            key={`${payload.stopName}:${payload.startIndex}:${payload.files.length}`}
            payload={payload}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

type LightboxBodyProps = { payload: ProofLightboxPayload };

function LightboxBody({ payload }: LightboxBodyProps) {
  const { files, startIndex, stopName } = payload;
  const [index, setIndex] = useState(startIndex);
  const file = files[index];
  const hasMany = files.length > 1;

  const step = (offset: number) =>
    setIndex((current) => (current + offset + files.length) % files.length);

  // Arrow keys step through the files while the lightbox is open.
  useEffect(() => {
    if (!hasMany) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      const offset = { ArrowLeft: -1, ArrowRight: 1 }[event.key];

      if (offset) {
        setIndex((current) => (current + offset + files.length) % files.length);
      }
    }

    // Capture phase: the dialog popup stops keydown from bubbling out of it.
    document.addEventListener("keydown", handleKeyDown, true);

    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [files.length, hasMany]);

  if (!file) {
    return null;
  }

  return (
    <div className="grid gap-3">
      <div className="pr-8">
        <DialogTitle>
          {PROOF_FILE_KIND_LABELS[file.kind]} · {stopName}
        </DialogTitle>
        <DialogDescription>
          Uploaded <OrganizationDateTime value={file.uploadedAt} />
          {hasMany ? ` · ${index + 1} of ${files.length}` : null}
        </DialogDescription>
      </div>
      <a
        className="bg-muted flex justify-center overflow-hidden rounded-lg"
        href={file.url}
        rel="noreferrer"
        target="_blank"
      >
        <img
          alt={`${PROOF_FILE_KIND_LABELS[file.kind]} at ${stopName}`}
          className={
            file.kind === "signature"
              ? "max-h-[70vh] w-full bg-white object-contain p-4"
              : "max-h-[70vh] w-full object-contain"
          }
          src={file.url}
        />
      </a>
      {hasMany ? (
        <div className="flex justify-between">
          <Button onClick={() => step(-1)} size="sm" variant="ghost">
            <ChevronLeft />
            Previous
          </Button>
          <Button onClick={() => step(1)} size="sm" variant="ghost">
            Next
            <ChevronRight />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
