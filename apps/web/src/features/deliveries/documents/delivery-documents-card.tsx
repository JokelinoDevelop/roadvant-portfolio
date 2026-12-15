import { MAX_DOCUMENTS_PER_DELIVERY } from "@roadvant/shared/delivery-documents";
import { useQuery } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { useState } from "react";
import type { DragEvent } from "react";

import { SectionCard, SectionCardNote } from "@/components/app/section-card";
import { useDialogState } from "@/components/app/use-dialog-state";
import { DataTableError } from "@/components/table/data-table-error";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { DocumentRow } from "./document-row";
import { documentsQueries } from "./documents.queries";
import { DocumentLightbox } from "./open-document/document-lightbox";
import type { DocumentLightboxPayload } from "./open-document/document-lightbox";
import { useOpenDocument } from "./open-document/use-open-document";
import { DocumentAddMenu } from "./upload-documents/document-add-menu";
import { DocumentUploadList } from "./upload-documents/document-upload-list";
import { useDocumentUploads } from "./upload-documents/use-document-uploads";

type DeliveryDocumentsCardProps = {
  organizationId: string;
  deliveryId: string;
  canManage: boolean;
};

/**
 * The delivery's paperwork: rate confirmation, bills of lading, invoices and
 * receipts. Available in every status, since invoices arrive after delivery.
 */
export function DeliveryDocumentsCard({
  organizationId,
  deliveryId,
  canManage,
}: DeliveryDocumentsCardProps) {
  const lightbox = useDialogState<DocumentLightboxPayload>();

  const { uploads, uploadFiles, dismiss } = useDocumentUploads(
    organizationId,
    deliveryId
  );

  const { data, error, isError, isPending, refetch } = useQuery(
    documentsQueries.delivery(organizationId, deliveryId)
  );

  const openDocument = useOpenDocument(
    organizationId,
    deliveryId,
    (document, url) => lightbox.show({ document, url })
  );

  const atCap = (data?.length ?? 0) >= MAX_DOCUMENTS_PER_DELIVERY;

  const [isDragging, setIsDragging] = useState(false);
  const isEmpty = data !== undefined && data.length === 0;
  const canAdd = canManage && !atCap;

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    // Only files from the computer: text dragged across the page is not ours.
    if (canAdd && event.dataTransfer.types.includes("Files")) {
      event.preventDefault();
      setIsDragging(true);
    }
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    // Moving over the card's own rows also leaves and enters.
    // SAFETY: A drag's related target is an element of the page or null.
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    if (!isDragging) {
      return;
    }

    event.preventDefault();
    setIsDragging(false);

    if (event.dataTransfer.files.length > 0) {
      // A dropped file says nothing of what it is: the first one on a load
      // is nearly always the rate confirmation, and the row can change it.
      uploadFiles(
        [...event.dataTransfer.files],
        isEmpty ? "rate_confirmation" : "other"
      );
    }
  }

  return (
    <div
      className="grid"
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <SectionCard
        action={canAdd ? <DocumentAddMenu onFiles={uploadFiles} /> : null}
        aria-label="Documents"
        className={cn(isDragging && "border-primary ring-primary/20 ring-3")}
        id="documents"
        title="Documents"
      >
        {isDragging ? (
          <p className="border-primary text-primary-text bg-info-soft/40 flex items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-4 text-sm font-medium">
            <Upload aria-hidden="true" className="size-4" />
            Drop to upload
          </p>
        ) : null}
        {canManage && atCap ? (
          <SectionCardNote>
            This load has the maximum of {MAX_DOCUMENTS_PER_DELIVERY} documents.
            Delete one to upload another.
          </SectionCardNote>
        ) : null}
        <DocumentUploadList onDismiss={dismiss} uploads={uploads} />

        {isPending ? (
          <div aria-label="Loading documents" className="grid gap-2 py-2">
            <Skeleton className="h-5 w-64" />
            <Skeleton className="h-5 w-48" />
          </div>
        ) : null}

        {isError && !data ? (
          <DataTableError
            description="Check your connection and try loading the documents again."
            error={error}
            onRetry={() => {
              refetch();
            }}
            title="Couldn't load documents"
          />
        ) : null}

        {isEmpty && !isDragging && uploads.length === 0 ? (
          <SectionCardNote>
            No documents yet.
            {canManage
              ? " Drop the rate confirmation and bills of lading here, or use Add."
              : ""}
          </SectionCardNote>
        ) : null}

        {data && data.length > 0 ? (
          <ul aria-label="Load documents" className="grid gap-3.5">
            {data.map((document) => (
              <DocumentRow
                canManage={canManage}
                deliveryId={deliveryId}
                document={document}
                key={document.id}
                onOpen={(target) => {
                  void openDocument(target);
                }}
                organizationId={organizationId}
              />
            ))}
          </ul>
        ) : null}

        <DocumentLightbox
          onOpenChange={(open) => {
            if (!open) {
              lightbox.hide();
            }
          }}
          onOpenChangeComplete={lightbox.handleTransitionComplete}
          open={lightbox.open}
          payload={lightbox.payload}
        />
      </SectionCard>
    </div>
  );
}
