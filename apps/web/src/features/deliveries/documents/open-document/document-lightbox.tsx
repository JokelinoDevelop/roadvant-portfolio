import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

import { DOCUMENT_KIND_LABELS } from "../document-labels";
import type { DeliveryDocument } from "../documents.types";

export type DocumentLightboxPayload = {
  document: DeliveryDocument;
  url: string;
};

type DocumentLightboxProps = {
  open: boolean;
  payload: DocumentLightboxPayload | null;
  onOpenChange: (open: boolean) => void;
  onOpenChangeComplete: (open: boolean) => void;
};

/** A full-size view of an image document; the image links to the original. */
export function DocumentLightbox({
  open,
  payload,
  onOpenChange,
  onOpenChangeComplete,
}: DocumentLightboxProps) {
  return (
    <Dialog
      onOpenChange={onOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      open={open}
    >
      <DialogContent className="sm:max-w-3xl">
        {payload ? (
          <div className="grid gap-3">
            <div className="pr-8">
              <DialogTitle>{payload.document.displayName}</DialogTitle>
              <DialogDescription>
                {DOCUMENT_KIND_LABELS[payload.document.kind]}
              </DialogDescription>
            </div>
            <a
              className="bg-muted flex justify-center overflow-hidden rounded-lg"
              href={payload.url}
              rel="noreferrer"
              target="_blank"
            >
              <img
                alt={payload.document.displayName}
                className="max-h-[70vh] w-full object-contain"
                src={payload.url}
              />
            </a>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
