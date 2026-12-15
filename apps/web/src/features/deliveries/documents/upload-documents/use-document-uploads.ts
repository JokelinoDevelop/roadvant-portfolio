import type { DeliveryDocumentKind } from "@roadvant/shared/delivery-documents";
import { useState } from "react";

import { randomUuid } from "@/lib/random-uuid";

import { checkDocumentFile } from "./document-file";
import { useUploadDocument } from "./upload-document.mutation";

/** A file being uploaded, or one that failed and waits to be dismissed. */
export type DocumentUpload = {
  id: string;
  fileName: string;
  progress: number;
  error: string | null;
};

/**
 * Uploads dropped files side by side and tracks each one's progress and
 * failure. A finished file leaves this list: the documents list, refreshed
 * by the mutation, shows it from then on.
 */
export function useDocumentUploads(organizationId: string, deliveryId: string) {
  const [uploads, setUploads] = useState<DocumentUpload[]>([]);
  const { mutateAsync } = useUploadDocument(organizationId, deliveryId);

  function update(id: string, changes: Partial<DocumentUpload>) {
    setUploads((current) =>
      current.map((upload) =>
        upload.id === id ? { ...upload, ...changes } : upload
      )
    );
  }

  function dismiss(id: string) {
    setUploads((current) => current.filter((upload) => upload.id !== id));
  }

  async function uploadFile(file: File, kind: DeliveryDocumentKind) {
    const id = randomUuid();
    const checked = checkDocumentFile(file);

    setUploads((current) => [
      ...current,
      {
        id,
        fileName: file.name,
        progress: 0,
        error: checked.ok ? null : checked.message,
      },
    ]);

    if (!checked.ok) {
      return;
    }

    try {
      await mutateAsync({
        file,
        kind,
        contentType: checked.contentType,
        displayName: checked.displayName,
        onProgress: (progress) => update(id, { progress }),
      });

      dismiss(id);
    } catch (error) {
      update(id, {
        error:
          error instanceof Error ? error.message : "The upload did not finish.",
      });
    }
  }

  function uploadFiles(files: Iterable<File>, kind: DeliveryDocumentKind) {
    for (const file of files) {
      void uploadFile(file, kind);
    }
  }

  return { uploads, uploadFiles, dismiss };
}
