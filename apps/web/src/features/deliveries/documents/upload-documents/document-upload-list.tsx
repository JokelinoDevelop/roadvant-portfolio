import { CircleAlert, X } from "lucide-react";

import { Button } from "@/components/ui/button";

import type { DocumentUpload } from "./use-document-uploads";

type DocumentUploadListProps = {
  uploads: DocumentUpload[];
  onDismiss: (id: string) => void;
};

/** Files on their way up, and failures that stay until dismissed. */
export function DocumentUploadList({
  uploads,
  onDismiss,
}: DocumentUploadListProps) {
  if (uploads.length === 0) {
    return null;
  }

  return (
    <ul aria-label="Uploads" className="grid gap-1.5">
      {uploads.map((upload) => (
        <li
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 text-sm"
          key={upload.id}
        >
          <div className="min-w-0">
            <p className="truncate">{upload.fileName}</p>
            {upload.error ? (
              <p
                className="text-destructive-text flex items-center gap-1 text-xs"
                role="alert"
              >
                <CircleAlert aria-hidden="true" className="size-3 shrink-0" />
                {upload.error}
              </p>
            ) : (
              <progress
                aria-label={`Uploading ${upload.fileName}`}
                className="accent-primary h-1 w-full"
                max={1}
                value={upload.progress}
              />
            )}
          </div>
          {upload.error ? (
            <Button
              aria-label={`Dismiss ${upload.fileName}`}
              onClick={() => onDismiss(upload.id)}
              size="icon-xs"
              variant="ghost"
            >
              <X aria-hidden="true" />
            </Button>
          ) : (
            <span className="text-muted-foreground text-xs tabular-nums">
              {Math.round(upload.progress * 100)}%
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
